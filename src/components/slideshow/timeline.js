// When every slide starts and how long it lasts -- worked out before a single pixel is
// drawn, so the arithmetic that decides whether the last photograph lands on the last bar
// of the music is a pure function with a test, not something buried in a render loop.
//
// Nothing here touches a canvas, a file or the network on purpose.

// Extension included deliberately: this module is loaded directly by `node --test`, whose
// ESM resolver does not guess extensions the way Vite's does.
import { DEFAULT_THEME, THEMES } from './themes.js';

export const FPS = 30;
// The design grid. Every size in draw.js is a fraction of this and multiplied back up, so
// this stays 1920 whatever resolution the file is actually encoded at.
export const WIDTH = 1920;
export const HEIGHT = 1080;

// What the exported file is. 1080p is the default because a chapel projector is unforgiving;
// 720p exists for a tired office PC and for a file small enough to send on WhatsApp.
//
// Bitrates are here rather than in encode.js so the page can quote a file size without
// pulling in the encoder -- encode.js is dynamically imported and is most of a megabyte.
export const RESOLUTIONS = {
  '1080p': { label: '1080p — for a projector', width: 1920, height: 1080, bitrate: 8e6 },
  '720p': { label: '720p — smaller file, faster', width: 1280, height: 720, bitrate: 4.5e6 },
};
export const DEFAULT_RESOLUTION = '1080p';
export const AUDIO_BITRATE = 192e3;

/**
 * Roughly how big the finished mp4 will be, in bytes.
 *
 * Constant-ish bitrate encoding means duration times bitrate is close enough to be worth
 * quoting, and knowing it before committing to a render is the difference between a decision
 * and a hope -- will this fit on the USB stick, can it be sent to the family overseas.
 */
export const estimateBytes = (seconds, resolution = DEFAULT_RESOLUTION, withAudio = true) => {
  const video = (RESOLUTIONS[resolution] ?? RESOLUTIONS[DEFAULT_RESOLUTION]).bitrate;
  return ((video + (withAudio ? AUDIO_BITRATE : 0)) * Math.max(0, seconds)) / 8;
};

export const TITLE_SECONDS = 4;
export const CLOSING_SECONDS = 5;
// How long one slide takes to become the next. Also the window during which the outgoing
// slide is still on screen and still moving.
export const TRANSITION_SECONDS = 1;
// Below three seconds a photograph is a flicker; above eight it is a held stare. The song
// decides everything between those two.
export const MIN_PHOTO_SECONDS = 3;
export const MAX_PHOTO_SECONDS = 8;
export const DEFAULT_PHOTO_SECONDS = 5;
// Long enough to read as the music settling rather than being switched off. It has to stay
// under CLOSING_SECONDS, or the fade would begin before the closing card does and start
// pulling the song down while photographs are still on screen.
export const AUDIO_FADE_SECONDS = 4.5;
// Starting a song mid-track means starting mid-waveform, which is an audible click.
export const AUDIO_RISE_SECONDS = 0.4;

// ponytail: transitions are assigned round-robin rather than chosen per photo. Round-robin
// can never repeat itself back to back, which is the only property that actually matters --
// and it spares an operator forty dropdowns on the morning of a funeral. Which transitions
// are in the rotation is the theme's business; a theme offering exactly one uses it
// throughout, which is what a conservative service wants.

// Ken Burns focal points, in fractions of the frame. The photo drifts from one to another
// while it zooms, which is what stops a slideshow looking like a stack of stills. Five of
// them against four transitions means the pairing does not visibly loop.
const FOCUS = [
  [0.5, 0.5],
  [0.42, 0.42],
  [0.58, 0.45],
  [0.5, 0.38],
  [0.55, 0.6],
];
const ZOOM = 1.12;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * The cue sheet for one slideshow.
 *
 * `fit` explains what the arithmetic had to do, so the page can say it out loud:
 *   'song'    -- the show is exactly as long as the song
 *   'floor'   -- too many photos for the song; the show runs past the end of the music
 *   'ceiling' -- too few photos; the song is faded out early rather than held on one face
 *   'none'    -- no song chosen, fixed five seconds each
 */
export function buildTimeline({ photoCount, songSeconds, theme = THEMES[DEFAULT_THEME] }) {
  if (!photoCount) return { cues: [], duration: 0, photoSeconds: 0, fit: 'none', theme };

  let photoSeconds = DEFAULT_PHOTO_SECONDS;
  let fit = 'none';

  if (songSeconds > 0) {
    const available = songSeconds - TITLE_SECONDS - CLOSING_SECONDS;
    const raw = available / photoCount;
    photoSeconds = clamp(raw, MIN_PHOTO_SECONDS, MAX_PHOTO_SECONDS);
    fit = raw < MIN_PHOTO_SECONDS ? 'floor' : raw > MAX_PHOTO_SECONDS ? 'ceiling' : 'song';
  }

  const cues = [{ kind: 'title', start: 0, duration: TITLE_SECONDS, transition: null }];

  for (let i = 0; i < photoCount; i++) {
    // Alternating in/out so consecutive photographs never drift the same way.
    const zoomIn = i % 2 === 0;
    cues.push({
      kind: 'photo',
      photo: i,
      start: TITLE_SECONDS + i * photoSeconds,
      duration: photoSeconds,
      transition: theme.transitions[i % theme.transitions.length],
      from: { scale: zoomIn ? 1 : ZOOM, focus: FOCUS[i % FOCUS.length] },
      to: { scale: zoomIn ? ZOOM : 1, focus: FOCUS[(i + 2) % FOCUS.length] },
    });
  }

  cues.push({
    kind: 'closing',
    start: TITLE_SECONDS + photoCount * photoSeconds,
    duration: CLOSING_SECONDS,
    transition: 'dip',
  });

  const last = cues[cues.length - 1];
  // The theme travels with the cue sheet so drawFrame does not need it as a separate
  // argument threaded through every paint function.
  return { cues, duration: last.start + last.duration, photoSeconds, fit, theme };
}

// How much of a photograph has to survive a fill-the-frame crop before that crop stops being
// acceptable. A 4:3 landscape keeps 75% of its height and fills the frame, which is what you
// want. A portrait keeps about a third -- and on a photograph of a person, the third that
// goes is the head.
const CROP_TOLERANCE = 0.72;

/**
 * Whether a photograph should fill the frame (cropping to fit) or sit whole inside it.
 *
 * Lives in this file rather than in draw.js because this file is the pure, node-testable
 * half: draw.js needs a canvas to do anything at all, and this rule is the part worth
 * pinning with a test.
 */
export function fitMode(sourceAspect, frameAspect) {
  if (!(sourceAspect > 0) || !(frameAspect > 0)) return 'cover';
  const kept = Math.min(sourceAspect, frameAspect) / Math.max(sourceAspect, frameAspect);
  return kept >= CROP_TOLERANCE ? 'cover' : 'contain';
}

/**
 * How loud the music is at `t` seconds into the show.
 *
 * One function for two very different consumers on purpose. The exported file applies this
 * per sample while building the audio track; the preview applies it per animation frame to
 * an <audio> element's volume. They used to disagree -- the file faded out and the preview
 * stopped dead -- which meant the operator was reviewing something the family would never
 * hear. Anything that reaches the family's ears has to be decided in one place.
 *
 * `duration` is when the AUDIO ends, which is not always when the show ends: too many
 * photographs for the song and the music runs out first, and the fade belongs at the end of
 * the music rather than over silence.
 */
export function musicGain(t, duration, fadeIn = false) {
  if (!(duration > 0)) return 0;
  const rise = fadeIn ? Math.min(AUDIO_RISE_SECONDS, duration) : 0;
  const fall = Math.min(AUDIO_FADE_SECONDS, duration);

  let gain = 1;
  if (rise && t < rise) gain = t / rise;
  const remaining = duration - t;
  if (remaining < fall) gain = Math.min(gain, remaining / fall);
  return clamp(gain, 0, 1);
}

/** Index of the cue on screen at `t`. Clamped, so t past the end holds the closing card. */
export function cueIndexAt(cues, t) {
  if (!cues.length) return -1;
  for (let i = cues.length - 1; i >= 0; i--) {
    if (t >= cues[i].start) return i;
  }
  return 0;
}

/**
 * Which photographs need to be decoded to draw the frame at `t` -- the current one, and the
 * outgoing one while it is still sliding off. Callers use this to load exactly two bitmaps
 * instead of forty: at full resolution, forty phone photographs are about two gigabytes of
 * pixels and the tab dies.
 */
export function photosNeededAt(cues, t) {
  const i = cueIndexAt(cues, t);
  if (i < 0) return [];
  const needed = [];
  if (cues[i].kind === 'photo') needed.push(cues[i].photo);
  const inTransition = t - cues[i].start < TRANSITION_SECONDS;
  const prev = cues[i - 1];
  if (inTransition && prev?.kind === 'photo') needed.push(prev.photo);
  // One ahead, so the decode is already done by the time the transition starts.
  const next = cues[i + 1];
  if (next?.kind === 'photo') needed.push(next.photo);
  return needed;
}
