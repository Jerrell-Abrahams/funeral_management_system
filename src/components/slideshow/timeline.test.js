import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimeline,
  cueIndexAt,
  fitMode,
  musicGain,
  photosNeededAt,
  AUDIO_FADE_SECONDS,
  AUDIO_RISE_SECONDS,
  MIN_PHOTO_SECONDS,
  MAX_PHOTO_SECONDS,
  DEFAULT_PHOTO_SECONDS,
  TITLE_SECONDS,
  CLOSING_SECONDS,
} from './timeline.js';
import { DEFAULT_THEME, THEMES, withAlpha } from './themes.js';

const close = (a, b) => Math.abs(a - b) < 1e-9;

test('a show with a song is exactly as long as the song', () => {
  const { duration, fit, photoSeconds } = buildTimeline({ photoCount: 40, songSeconds: 180 });
  assert.ok(close(duration, 180), `${duration} should be 180`);
  assert.equal(fit, 'song');
  assert.ok(photoSeconds > MIN_PHOTO_SECONDS && photoSeconds < MAX_PHOTO_SECONDS);
});

test('too many photos for the song hits the floor rather than flickering', () => {
  const { duration, fit, photoSeconds } = buildTimeline({ photoCount: 40, songSeconds: 60 });
  assert.equal(photoSeconds, MIN_PHOTO_SECONDS);
  assert.equal(fit, 'floor');
  // The show now outlasts the music -- the page warns about this, it is not silently fine.
  assert.ok(duration > 60);
});

test('too few photos for the song hits the ceiling rather than staring', () => {
  const { fit, photoSeconds } = buildTimeline({ photoCount: 4, songSeconds: 600 });
  assert.equal(photoSeconds, MAX_PHOTO_SECONDS);
  assert.equal(fit, 'ceiling');
});

test('no song falls back to a fixed five seconds', () => {
  const { photoSeconds, fit, duration } = buildTimeline({ photoCount: 10 });
  assert.equal(photoSeconds, DEFAULT_PHOTO_SECONDS);
  assert.equal(fit, 'none');
  assert.ok(close(duration, TITLE_SECONDS + 10 * DEFAULT_PHOTO_SECONDS + CLOSING_SECONDS));
});

test('no photos is an empty show, not a crash', () => {
  const t = buildTimeline({ photoCount: 0, songSeconds: 180 });
  assert.deepEqual(t.cues, []);
  assert.equal(t.duration, 0);
  assert.equal(cueIndexAt(t.cues, 4), -1);
  assert.deepEqual(photosNeededAt(t.cues, 4), []);
});

test('cues are contiguous and end exactly on the duration', () => {
  const { cues, duration } = buildTimeline({ photoCount: 13, songSeconds: 200 });
  for (let i = 1; i < cues.length; i++) {
    assert.ok(
      close(cues[i - 1].start + cues[i - 1].duration, cues[i].start),
      `gap before cue ${i}`
    );
  }
  const last = cues[cues.length - 1];
  assert.ok(close(last.start + last.duration, duration));
});

test('the show opens on a title card and closes on a closing card', () => {
  const { cues } = buildTimeline({ photoCount: 3, songSeconds: 60 });
  assert.equal(cues[0].kind, 'title');
  assert.equal(cues[cues.length - 1].kind, 'closing');
  assert.deepEqual(
    cues.slice(1, -1).map((c) => c.photo),
    [0, 1, 2]
  );
});

test('no photograph enters the same way as the one before it', () => {
  const { cues } = buildTimeline({ photoCount: 40, songSeconds: 180 });
  const photos = cues.filter((c) => c.kind === 'photo');
  for (let i = 1; i < photos.length; i++) {
    assert.notEqual(photos[i].transition, photos[i - 1].transition, `repeat at photo ${i}`);
  }
});

test('a theme with one transition uses it throughout', () => {
  // Traditional is deliberately monotonous -- that is what "conservative" buys. The
  // round-robin must degrade to "always crossfade" rather than misbehaving on a list of one.
  const { cues } = buildTimeline({
    photoCount: 12,
    songSeconds: 120,
    theme: THEMES.traditional,
  });
  const used = new Set(cues.filter((c) => c.kind === 'photo').map((c) => c.transition));
  assert.deepEqual([...used], ['crossfade']);
});

test('a theme only ever uses transitions it declares', () => {
  for (const [key, theme] of Object.entries(THEMES)) {
    const { cues } = buildTimeline({ photoCount: 20, songSeconds: 150, theme });
    for (const cue of cues.filter((c) => c.kind === 'photo')) {
      assert.ok(theme.transitions.includes(cue.transition), `${key} used ${cue.transition}`);
    }
  }
});

test('the theme travels with the cue sheet, empty show included', () => {
  // drawFrame reads it off the timeline rather than taking it as another argument, so a
  // timeline without one would paint undefined colours.
  assert.equal(buildTimeline({ photoCount: 3, theme: THEMES.gospel }).theme, THEMES.gospel);
  assert.equal(buildTimeline({ photoCount: 0 }).theme, THEMES[DEFAULT_THEME]);
});

test('every theme is drawable -- no palette is half-filled', () => {
  for (const [key, theme] of Object.entries(THEMES)) {
    for (const field of ['name', 'description', 'bg', 'ink', 'accent', 'quiet', 'scrim']) {
      assert.ok(theme[field], `${key} is missing ${field}`);
    }
    assert.ok(theme.transitions.length > 0, `${key} has no transitions`);
    assert.ok(
      theme.backdrop === null || ['glow', 'vignette'].includes(theme.backdrop),
      `${key} has an unknown backdrop`
    );
  }
});

test('withAlpha turns a palette hex into a canvas gradient stop', () => {
  assert.equal(withAlpha('#b8975a', 0.5), 'rgba(184, 151, 90, 0.5)');
  assert.equal(withAlpha('#000000', 0), 'rgba(0, 0, 0, 0)');
  // Gradients need a valid stop even if a palette is ever mistyped; a throw here would kill
  // the whole render rather than one colour.
  assert.equal(withAlpha('not a colour', 0.3), 'rgba(0, 0, 0, 0.3)');
});

test('every photograph actually moves', () => {
  const { cues } = buildTimeline({ photoCount: 6, songSeconds: 90 });
  for (const cue of cues.filter((c) => c.kind === 'photo')) {
    const moved =
      cue.from.scale !== cue.to.scale ||
      cue.from.focus[0] !== cue.to.focus[0] ||
      cue.from.focus[1] !== cue.to.focus[1];
    assert.ok(moved, `photo ${cue.photo} is a still`);
  }
});

test('only the two photographs on screen are ever needed at once', () => {
  const { cues, duration } = buildTimeline({ photoCount: 40, songSeconds: 180 });
  for (let t = 0; t < duration; t += 0.25) {
    // Current, outgoing and the one being prefetched -- never the whole album.
    assert.ok(photosNeededAt(cues, t).length <= 3, `too many bitmaps at t=${t}`);
  }
});

const FRAME = 16 / 9;

test('ordinary landscape photographs still fill the frame', () => {
  assert.equal(fitMode(16 / 9, FRAME), 'cover');
  assert.equal(fitMode(4 / 3, FRAME), 'cover', 'a 4:3 camera photo loses 25% of its height, which is fine');
  assert.equal(fitMode(3 / 2, FRAME), 'cover');
});

test('portraits are never cropped to fill -- that is where the head goes', () => {
  assert.equal(fitMode(3 / 4, FRAME), 'contain');
  assert.equal(fitMode(9 / 16, FRAME), 'contain');
  assert.equal(fitMode(1, FRAME), 'contain', 'a square photo would lose 44% of its height');
});

test('a panorama is letterboxed rather than having its ends cut off', () => {
  assert.equal(fitMode(3, FRAME), 'contain');
});

test('a bitmap with no usable size falls back to filling rather than dividing by zero', () => {
  assert.equal(fitMode(0, FRAME), 'cover');
  assert.equal(fitMode(NaN, FRAME), 'cover');
  assert.equal(fitMode(4 / 3, 0), 'cover');
});

test('mid-transition needs the outgoing photograph too', () => {
  const { cues } = buildTimeline({ photoCount: 5, songSeconds: 90 });
  const second = cues.find((c) => c.kind === 'photo' && c.photo === 1);
  assert.ok(photosNeededAt(cues, second.start + 0.2).includes(0));
  assert.ok(!photosNeededAt(cues, second.start + second.duration - 0.1).includes(0));
});

test('the music comes down at the end instead of being cut off', () => {
  // The complaint that produced musicGain: the exported file faded and the preview stopped
  // dead, so the operator reviewed something the family would never hear.
  assert.equal(musicGain(0, 60), 1, 'full volume from the start when there is no offset');
  assert.equal(musicGain(30, 60), 1);
  assert.equal(musicGain(60, 60), 0, 'silent exactly as it ends');
  assert.ok(musicGain(60 - AUDIO_FADE_SECONDS / 2, 60) < 0.6, 'halfway down at halfway through');

  // Monotonic through the fade -- no bump back up on the way out.
  let previous = 1;
  for (let t = 60 - AUDIO_FADE_SECONDS; t <= 60; t += 0.1) {
    const gain = musicGain(t, 60);
    assert.ok(gain <= previous + 1e-9, `gain rose at t=${t}`);
    previous = gain;
  }
});

test('a song started mid-track rises instead of clicking', () => {
  assert.equal(musicGain(0, 60, true), 0);
  assert.ok(musicGain(AUDIO_RISE_SECONDS / 2, 60, true) > 0.4);
  assert.equal(musicGain(AUDIO_RISE_SECONDS, 60, true), 1);
  // No rise when the song plays from its own beginning.
  assert.equal(musicGain(0, 60, false), 1);
});

test('a show shorter than the fade still ends silent', () => {
  // Two photographs and a ten-second song: the fade cannot be longer than the music.
  assert.equal(musicGain(1, 1), 0);
  assert.ok(musicGain(0.5, 1) > 0 && musicGain(0.5, 1) < 1);
});

test('gain is never outside 0..1 -- an <audio> element throws on anything else', () => {
  for (const [t, d] of [[-5, 60], [999, 60], [0, 0], [0, -1], [30, 60]]) {
    const gain = musicGain(t, d);
    assert.ok(gain >= 0 && gain <= 1, `musicGain(${t}, ${d}) = ${gain}`);
  }
});

test('the fade fits inside the closing card', () => {
  // If the fade were longer than the closing card it would start pulling the song down while
  // photographs were still on screen, which reads as a fault rather than as an ending.
  assert.ok(
    AUDIO_FADE_SECONDS <= CLOSING_SECONDS,
    `a ${AUDIO_FADE_SECONDS}s fade does not fit a ${CLOSING_SECONDS}s closing card`
  );
});
