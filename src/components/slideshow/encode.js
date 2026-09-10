// Turning the preview into a file the family can keep.
//
// mediabunny wraps the browser's own WebCodecs encoder, so H.264 is done in hardware and no
// codec ships in the bundle -- which is the whole reason this feature exists without a
// server. Frames are drawn and encoded one at a time rather than screen-recorded, so a
// stutter on the office PC cannot land in the file: the render is slower than the machine,
// never the other way round.

import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
} from 'mediabunny';
import { drawFrame, ensureFonts } from './draw';
import {
  AUDIO_BITRATE,
  DEFAULT_RESOLUTION,
  FPS,
  musicGain,
  RESOLUTIONS,
} from './timeline';

// A 1080p30 frame is roughly 8MP of drawing plus an encode. Yielding to the event loop this
// often keeps the progress bar and the cancel button alive without measurably slowing the
// render. Awaiting the encoder alone is not enough: when its queue is not full those
// promises resolve on the microtask queue, which never lets the browser paint.
const YIELD_EVERY = 10;

/**
 * The song, cut to the length of the show and faded out at the end.
 *
 * A song longer than the show would otherwise be chopped off mid-bar. A song shorter than
 * the show is left as it is and the video finishes in silence -- the page warns about that
 * case before anyone presses render, because the fix is a longer song, not a shorter fade.
 */
function trimAndFade(buffer, seconds, startSeconds = 0) {
  const rate = buffer.sampleRate;
  // Where the operator set the song to begin. Half the songs a family chooses open with a
  // slow intro or dead air, and without this it lands under the title card.
  const from = Math.min(Math.max(0, Math.floor(startSeconds * rate)), buffer.length - 1);
  const length = Math.min(buffer.length - from, Math.max(1, Math.ceil(seconds * rate)));

  const out = new AudioBuffer({
    length,
    sampleRate: rate,
    numberOfChannels: buffer.numberOfChannels,
  });

  // The same curve the preview plays, from the same function -- see musicGain. Applied per
  // sample here, per animation frame there.
  const playedFor = length / rate;
  const fadeIn = from > 0;

  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const source = buffer.getChannelData(channel);
    const target = out.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      target[i] = source[from + i] * musicGain(i / rate, playedFor, fadeIn);
    }
  }

  return out;
}

/**
 * Renders the whole show and resolves with an mp4 Blob, or null if it was cancelled.
 *
 * ponytail: this runs on the main thread. A worker would keep the UI perfectly smooth, but
 * it would also mean shipping the draw code twice over a message boundary and losing
 * document.fonts for the title card. The yield above buys enough smoothness for a job the
 * operator is watching a progress bar for anyway. Move it to a worker the day someone needs
 * to keep working in another tab of this app while a render runs.
 */
export async function renderToMp4({
  timeline,
  cache,
  service,
  audioBuffer,
  audioStart = 0,
  resolution = DEFAULT_RESOLUTION,
  onProgress,
  signal,
}) {
  await ensureFonts();

  const size = RESOLUTIONS[resolution] ?? RESOLUTIONS[DEFAULT_RESOLUTION];
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext('2d', { alpha: false });

  const output = new Output({
    // 'in-memory' puts the index at the front of the file. Some players -- and every phone
    // the family forwards this to -- refuse to scrub through an mp4 whose index is at the end.
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });

  const video = new CanvasSource(canvas, {
    codec: 'avc',
    quality: new Quality({ bitrate: size.bitrate }),
    keyFrameInterval: 2,
  });
  output.addVideoTrack(video, { frameRate: FPS });

  const audio = audioBuffer
    ? new AudioBufferSource({ codec: 'aac', quality: new Quality({ bitrate: AUDIO_BITRATE }) })
    : null;
  if (audio) output.addAudioTrack(audio);

  await output.start();
  if (audio) await audio.add(trimAndFade(audioBuffer, timeline.duration, audioStart));

  const frames = Math.round(timeline.duration * FPS);

  try {
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) {
        await output.cancel();
        return null;
      }

      const t = i / FPS;
      await cache.prepare(timeline.cues, t);
      drawFrame(ctx, timeline, cache, t, service);
      // Awaiting is what applies the encoder's backpressure -- without it the queue grows
      // until the tab runs out of memory somewhere around the third minute.
      await video.add(t, 1 / FPS);

      if (i % YIELD_EVERY === 0) {
        onProgress?.(i / frames);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    await output.finalize();
  } catch (error) {
    // Leaving an output started holds a hardware encoder open for the life of the tab.
    if (output.state === 'started') await output.cancel().catch(() => {});
    throw error;
  }

  onProgress?.(1);
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}

/** Filesystem-safe, and recognisable in a downloads folder six months later. */
export function videoFilename(service) {
  const name = (service?.deceased_name || 'slideshow')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 80);
  return `${name || 'slideshow'} - slideshow.mp4`;
}
