// Every pixel of the slideshow, drawn onto whatever canvas it is handed.
//
// The preview and the exported video call exactly the same function -- the preview at 960
// wide on a requestAnimationFrame clock, the export at 1920 on a frame counter. Everything
// below is sized as a fraction of a 1920-wide design and multiplied back up, which is what
// makes one drawing routine serve both. Two renderers that drift apart would mean the
// family is handed a video that does not look like the one the operator approved.

import { mediumDay } from '../../lib/format';
import {
  cueIndexAt,
  fitMode,
  HEIGHT,
  photosNeededAt,
  TRANSITION_SECONDS,
  WIDTH,
} from './timeline';
import { withAlpha } from './themes';

const DISPLAY = '"Cormorant Garamond", Georgia, serif';
const BODY = '"EB Garamond", Georgia, serif';

// A phone photograph decodes to about 48MB of RGBA; forty of them is two gigabytes and a
// dead tab. Capping the decode at 2048 wide still leaves nearly twice the pixels a 1080p
// frame can show at full Ken Burns zoom, so nothing soft ever reaches the video.
const DECODE_WIDTH = 2048;
// Current photo, the one still sliding off, and the one being prefetched -- plus one spare.
const CACHE_SIZE = 4;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const lerp = (a, b, p) => a + (b - a) * p;
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

/**
 * Turns a photograph a quarter turn at a time.
 *
 * Baked into the bitmap rather than applied as a transform at draw time, so everything
 * downstream -- fitMode, the cover crop, the Ken Burns rect -- sees the dimensions the
 * viewer will actually see. A landscape photograph turned on its side IS a portrait, and
 * has to letterbox like one; a draw-time rotation would have left every one of those
 * calculations quietly reasoning about the wrong shape.
 */
async function turn(bitmap, quarters) {
  if (!quarters) return bitmap;
  const sideways = quarters % 2 === 1;
  const w = sideways ? bitmap.height : bitmap.width;
  const h = sideways ? bitmap.width : bitmap.height;

  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.translate(w / 2, h / 2);
  ctx.rotate((quarters * Math.PI) / 2);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);

  const turned = await createImageBitmap(canvas);
  bitmap.close();
  return turned;
}

/**
 * Holds only the handful of decoded photographs the current moment needs.
 *
 * Takes the photo rows rather than bare files, because a row carries its rotation and the
 * rotation has to be applied before anything measures the image.
 *
 * ponytail: an insertion-ordered Map is the LRU. No library, no eviction policy beyond
 * "oldest one nobody is looking at", because the access pattern is a playhead moving
 * forwards through a list -- the least clever cache is the correct one here.
 */
export function createBitmapCache(items) {
  const loaded = new Map();
  const inFlight = new Map();
  let keep = new Set();
  let closed = false;

  function evict() {
    for (const index of loaded.keys()) {
      if (loaded.size <= CACHE_SIZE) return;
      // Never evict a photograph the playhead is about to draw, however old it is.
      if (keep.has(index)) continue;
      loaded.get(index).close();
      loaded.delete(index);
    }
  }

  function load(i) {
    if (loaded.has(i)) return Promise.resolve(loaded.get(i));
    if (inFlight.has(i)) return inFlight.get(i);
    const item = items[i];
    if (!item?.file) return Promise.resolve(null);

    const promise = createImageBitmap(item.file, {
      resizeWidth: DECODE_WIDTH,
      resizeQuality: 'high',
      // Phones record which way up they were held as EXIF metadata rather than rotating the
      // pixels. This applies it, so a photograph taken sideways is not sideways in the video.
      // It is the spec default, but stated because the whole rotation story depends on it.
      imageOrientation: 'from-image',
    })
      .then((decoded) => turn(decoded, item.rotation))
      .then((bitmap) => {
        inFlight.delete(i);
        // Closed while this was decoding: hand nothing back and release it immediately.
        if (closed) {
          bitmap.close();
          return null;
        }
        loaded.set(i, bitmap);
        // Built here rather than on first paint: doing it mid-frame would put the whole
        // cost into the one frame a portrait first appears, which is the most visible place
        // it could possibly land. Only for the photographs that will actually letterbox --
        // a landscape one fills the frame and never shows a bar.
        if (fitMode(bitmap.width / bitmap.height, WIDTH / HEIGHT) === 'contain') {
          makeBackdrop(bitmap);
        }
        evict();
        return bitmap;
      })
      .catch(() => {
        // A corrupt or unreadable file draws as black rather than killing the render. The
        // page has already refused anything that is not an image by MIME type.
        inFlight.delete(i);
        return null;
      });

    inFlight.set(i, promise);
    return promise;
  }

  return {
    /** Decodes whatever the frame at `t` will ask for. Await before drawing an export frame. */
    async prepare(cues, t) {
      const needed = photosNeededAt(cues, t);
      keep = new Set(needed);
      await Promise.all(needed.map(load));
    },
    /** Synchronous read for the draw loop. Undefined means "not decoded yet, draw black". */
    peek(i) {
      const bitmap = loaded.get(i);
      if (bitmap) {
        // Touch it so the LRU order reflects the playhead.
        loaded.delete(i);
        loaded.set(i, bitmap);
      }
      return bitmap;
    },
    close() {
      closed = true;
      for (const bitmap of loaded.values()) bitmap.close();
      loaded.clear();
    },
  };
}

/**
 * Canvas draws text with whatever font is available at that instant, and a webfont that
 * arrives one frame late means a title card rendered in Times New Roman -- permanently, in
 * an exported file nobody re-checks. Await this before the first frame.
 */
export async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all([
    document.fonts.load(`300 130px ${DISPLAY}`),
    document.fonts.load(`400 44px ${BODY}`),
    document.fonts.load(`italic 400 52px ${BODY}`),
  ]);
}

// Two scratch canvases so a transition can hold the outgoing and incoming slide side by
// side. Keyed by size, because the preview and the export run at different resolutions.
const scratches = new Map();
function scratchPair(w, h) {
  const key = `${w}x${h}`;
  let pair = scratches.get(key);
  if (!pair) {
    // Only ever two sizes in play (preview and export); anything else is a stale resize.
    if (scratches.size > 2) scratches.clear();
    pair = [0, 1].map(() => {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.imageSmoothingQuality = 'high';
      return { canvas, ctx };
    });
    scratches.set(key, pair);
  }
  return pair;
}

// The blurred backdrop that fills the bars beside a portrait.
//
// Blurred ONCE per photograph, when it is decoded, and kept. The first version blurred a
// 2048px bitmap on every single frame, which is where the choppiness on portraits came from:
// a blur wide enough to read as a backdrop is a large convolution kernel, and setting
// ctx.filter at all pushes the draw onto a slower path. Two portraits either side of a
// transition meant paying for it twice in one frame.
//
// Blurring into a small canvas and letting the browser's smoothing scale it back up IS a
// blur, and a softer one -- exactly what a backdrop wants. What is left per frame is a
// single drawImage from a 320px source, which costs nothing, so the backdrop keeps its full
// Ken Burns drift rather than having to be frozen to buy the frame rate back.
const BACKDROP_MAX = 320;
const BACKDROP_BLUR = 5;

// Keyed by the bitmap itself, so an entry cannot outlive the photograph it belongs to: when
// the LRU closes a bitmap and drops it, this goes with it. No parallel cache to invalidate.
const backdrops = new WeakMap();

function makeBackdrop(bitmap) {
  const scale = BACKDROP_MAX / Math.max(bitmap.width, bitmap.height);
  // Kept at the photograph's own aspect ratio, so drawCover crops it exactly the way it
  // crops the full-size original -- same function, thousandth of the pixels.
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = `blur(${BACKDROP_BLUR}px)`;
  ctx.drawImage(bitmap, 0, 0, w, h);

  backdrops.set(bitmap, canvas);
  return canvas;
}

const backdropFor = (bitmap) => backdrops.get(bitmap) ?? makeBackdrop(bitmap);

function fill(ctx, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

/** Wraps on words. A single word too long to fit is left to overflow rather than chopped. */
function wrap(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

function centredLines(ctx, lines, y, lineHeight) {
  lines.forEach((line, i) => ctx.fillText(line, ctx.canvas.width / 2, y + i * lineHeight));
}

/**
 * The theme's decoration, drawn rather than shipped.
 *
 * Only ever behind the title and closing cards. A photograph fills the frame, so decoration
 * under one is either invisible or in the way -- and the letterboxed portraits already have
 * their own blurred backdrop. Two gradients is the whole vocabulary, which is enough to make
 * "soft light from above" and "warm and enclosed" read as different rooms.
 */
function paintBackdrop(ctx, theme) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (!theme.backdrop) return;

  if (theme.backdrop === 'glow') {
    // Light entering from above the frame, not a disc floating in it: the source sits off
    // the top edge so what lands on screen is the falloff rather than the lamp.
    const glow = ctx.createRadialGradient(w / 2, -h * 0.15, 0, w / 2, -h * 0.15, h * 1.6);
    glow.addColorStop(0, withAlpha(theme.accent, 0.55));
    glow.addColorStop(0.45, withAlpha(theme.accent, 0.16));
    glow.addColorStop(1, withAlpha(theme.accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  // vignette: the corners fall away so the words sit in the lit part of the frame.
  const shade = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.95);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}

function paintTitle(ctx, service, local, theme) {
  const k = ctx.canvas.width / WIDTH;
  const mid = ctx.canvas.width / 2;
  fill(ctx, theme.bg);
  paintBackdrop(ctx, theme);

  // Opens out of the ground rather than cutting straight to a name.
  ctx.globalAlpha = clamp(local / 1.2, 0, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // "In loving memory of" by default, but some families say "Celebrating the life of" and
  // some want nothing at all above the name -- so an empty line draws nothing rather than
  // falling back to wording they did not choose.
  const titleLine = service?.title_line?.trim();
  if (titleLine) {
    ctx.fillStyle = theme.accent;
    ctx.font = `italic 400 ${44 * k}px ${BODY}`;
    ctx.fillText(titleLine, mid, 372 * k);
  }

  ctx.fillStyle = theme.ink;
  ctx.font = `300 ${130 * k}px ${DISPLAY}`;
  const name = service?.deceased_name || '';
  // A long double-barrelled name shrinks rather than running off the side of the frame.
  const maxName = 1500 * k;
  const measured = name ? ctx.measureText(name).width : 0;
  if (measured > maxName) {
    ctx.font = `300 ${130 * k * (maxName / measured)}px ${DISPLAY}`;
  }
  ctx.fillText(name, mid, 500 * k);

  ctx.fillStyle = theme.accent;
  ctx.fillRect(mid - 130 * k, 592 * k, 260 * k, Math.max(1, 1.5 * k));

  const born = mediumDay(service?.date_of_birth);
  const died = mediumDay(service?.date_of_death);
  const dates = born && died ? `${born} — ${died}` : born || died;
  if (dates) {
    ctx.fillStyle = theme.quiet;
    ctx.font = `400 ${42 * k}px ${BODY}`;
    ctx.fillText(dates, mid, 668 * k);
  }

  ctx.globalAlpha = 1;
}

function paintClosing(ctx, service, theme) {
  const k = ctx.canvas.width / WIDTH;
  const mid = ctx.canvas.width / 2;
  fill(ctx, theme.bg);
  paintBackdrop(ctx, theme);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxWidth = 1320 * k;
  // The closing verse is already on the service record for the pamphlet. Reusing it here
  // means the video and the printed booklet end on the same words, and the operator types
  // nothing twice.
  const verse = service?.closing_verse?.trim();

  if (verse) {
    ctx.fillStyle = theme.ink;
    ctx.font = `italic 400 ${54 * k}px ${BODY}`;
    const lines = wrap(ctx, verse, maxWidth);
    const lineHeight = 78 * k;
    const top = 540 * k - ((lines.length - 1) * lineHeight) / 2;
    centredLines(ctx, lines, top, lineHeight);

    const credit = service?.closing_verse_attribution?.trim();
    if (credit) {
      ctx.fillStyle = theme.accent;
      ctx.font = `400 ${36 * k}px ${BODY}`;
      ctx.fillText(credit, mid, top + lines.length * lineHeight + 26 * k);
    }
    return;
  }

  ctx.fillStyle = theme.ink;
  ctx.font = `400 ${52 * k}px ${BODY}`;
  const lines = wrap(ctx, 'Thank you for your love and support', maxWidth);
  centredLines(ctx, lines, 520 * k, 74 * k);

  const signature = service?.family_signature?.trim();
  if (signature) {
    ctx.fillStyle = theme.accent;
    ctx.font = `italic 400 ${40 * k}px ${BODY}`;
    ctx.fillText(signature, mid, 520 * k + lines.length * 74 * k + 20 * k);
  }
}

/**
 * One photograph, mid-drift.
 *
 * `p` is allowed past 1: while a photograph is sliding off it is still on screen, and
 * freezing it at the exact moment the next one starts moving is the thing that makes a
 * slideshow look like software. Extrapolating a fraction of a second past its own cue keeps
 * it travelling, and the source rectangle is clamped inside the image either way.
 */
/** Fills the frame, cropping whatever does not fit, drifting towards the focal point. */
function drawCover(ctx, bitmap, scale, fx, fy) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  let sw = bitmap.width;
  let sh = bitmap.height;
  if (sw / sh > w / h) sw = sh * (w / h);
  else sh = sw / (w / h);
  sw /= scale;
  sh /= scale;

  const sx = clamp((bitmap.width - sw) * fx, 0, bitmap.width - sw);
  const sy = clamp((bitmap.height - sh) * fy, 0, bitmap.height - sh);
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
}

/** The whole photograph, centred, nothing cropped. */
function drawContain(ctx, bitmap, scale) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const fit = Math.min(w / bitmap.width, h / bitmap.height) * scale;
  const dw = bitmap.width * fit;
  const dh = bitmap.height * fit;
  ctx.drawImage(bitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function paintPhoto(ctx, cue, p, bitmap, theme) {
  fill(ctx, theme.bg);
  if (!bitmap) return;

  const scale = lerp(cue.from.scale, cue.to.scale, p);
  const fx = lerp(cue.from.focus[0], cue.to.focus[0], p);
  const fy = lerp(cue.from.focus[1], cue.to.focus[1], p);

  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  if (fitMode(bitmap.width / bitmap.height, w / h) === 'cover') {
    drawCover(ctx, bitmap, scale, fx, fy);
    return;
  }

  // A portrait photograph in a 16:9 frame. Cropping it to fill would cut the head off the
  // person the service is for, and plain black bars either side look like a mistake on a
  // projector -- so the bars are a blurred, dimmed copy of the photograph itself. Nothing is
  // lost, and the frame still reads as one image. Every phone gallery does this; it is two
  // draws and a native canvas filter.
  // Drawn oversized: a blur samples past the edge of its source and leaves a darkened rim,
  // and the extra 15% pushes that rim off the frame.
  drawCover(ctx, backdropFor(bitmap), scale * 1.15, fx, fy);

  // Held back so the photograph in front is unmistakably the subject.
  ctx.fillStyle = theme.scrim;
  ctx.fillRect(0, 0, w, h);

  // The photograph cannot zoom past its own edges without cropping again -- the thing this
  // branch exists to avoid -- so it settles gently within the frame instead, while the
  // backdrop behind it carries the full Ken Burns drift.
  const grows = cue.to.scale > cue.from.scale;
  drawContain(ctx, bitmap, grows ? lerp(0.94, 1, p) : lerp(1, 0.94, p));
}

function paintCue(ctx, cue, local, cache, service, theme) {
  if (cue.kind === 'title') paintTitle(ctx, service, local, theme);
  else if (cue.kind === 'closing') paintClosing(ctx, service, theme);
  else paintPhoto(ctx, cue, local / cue.duration, cache.peek(cue.photo), theme);
}

function compose(ctx, from, to, transition, raw, theme) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const p = ease(clamp(raw, 0, 1));

  switch (transition) {
    case 'slide':
      ctx.drawImage(from, -p * w, 0);
      ctx.drawImage(to, (1 - p) * w, 0);
      break;

    case 'wipe': {
      ctx.drawImage(from, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, p * w, h);
      ctx.clip();
      ctx.drawImage(to, 0, 0);
      ctx.restore();
      // The gold hairline is what makes a wipe read as deliberate rather than as tearing.
      const edge = Math.max(2, w / 480);
      ctx.fillStyle = theme.accent;
      ctx.fillRect(p * w - edge / 2, 0, edge, h);
      break;
    }

    case 'dip':
      // Through the theme's ground, not between images: the half second of stillness is the
      // pause that separates the last photograph from the closing words. On a light theme it
      // dips through ivory rather than black, which is the whole point of it being a token.
      if (p < 0.5) {
        ctx.drawImage(from, 0, 0);
        ctx.globalAlpha = p * 2;
      } else {
        ctx.drawImage(to, 0, 0);
        ctx.globalAlpha = (1 - p) * 2;
      }
      fill(ctx, theme.bg);
      ctx.globalAlpha = 1;
      break;

    default:
      ctx.drawImage(from, 0, 0);
      ctx.globalAlpha = p;
      ctx.drawImage(to, 0, 0);
      ctx.globalAlpha = 1;
  }
}

/** The whole frame at time `t`. Synchronous -- call `cache.prepare(cues, t)` first. */
export function drawFrame(ctx, timeline, cache, t, service) {
  // Set here rather than wherever the canvas was made, so every caller gets it -- the
  // preview, the export and the fullscreen presentation all hand in their own context.
  //
  // This is not only about the blurred backdrop it was originally added for. A Ken Burns
  // zoom is a slow downscale of a 2048px photograph, and with the default 'low' filtering
  // that crawls: fine detail shimmers frame to frame as the sample points move. High-quality
  // filtering is what makes a slow drift read as motion rather than as noise.
  ctx.imageSmoothingQuality = 'high';

  const { cues, duration, theme } = timeline;
  if (!cues.length) {
    fill(ctx, theme.bg);
    return;
  }

  const i = cueIndexAt(cues, t);
  const cue = cues[i];
  const local = t - cue.start;
  const previous = cues[i - 1];
  const p = local / TRANSITION_SECONDS;

  if (previous && p < 1) {
    const [a, b] = scratchPair(ctx.canvas.width, ctx.canvas.height);
    paintCue(a.ctx, previous, t - previous.start, cache, service, theme);
    paintCue(b.ctx, cue, local, cache, service, theme);
    compose(ctx, a.canvas, b.canvas, cue.transition, p, theme);
  } else {
    paintCue(ctx, cue, local, cache, service, theme);
  }

  // Closes back into the theme's ground. Without this the final frame is a caption sitting
  // there until the player decides to stop, which reads as a file that was cut off.
  const remaining = duration - t;
  if (remaining < 1.5) {
    ctx.globalAlpha = clamp((1.5 - remaining) / 1.5, 0, 1);
    fill(ctx, theme.bg);
    ctx.globalAlpha = 1;
  }
}
