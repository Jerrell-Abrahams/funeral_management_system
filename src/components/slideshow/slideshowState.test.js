import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySavedOrder,
  applySavedRotations,
  collectRotations,
  DEFAULT_TITLE_LINE,
  readState,
  writeState,
} from './slideshowState.js';
import { DEFAULT_THEME } from './themes.js';
import { DEFAULT_RESOLUTION } from './timeline.js';

const photo = (name) => ({ file: { name } });
const names = (photos) => photos.map((p) => p.file.name);

test('an empty column reads as the defaults', () => {
  assert.deepEqual(readState({}), {
    themeKey: DEFAULT_THEME,
    titleLine: DEFAULT_TITLE_LINE,
    resolution: DEFAULT_RESOLUTION,
    songStart: 0,
    order: [],
    rotations: {},
  });
});

test('nonsense in the column never reaches the page', () => {
  // The browser writes this column directly, so a hand-edited row or an older shape must
  // degrade to defaults rather than putting `undefined` into a canvas fillStyle.
  const state = readState({
    theme: 'no-such-theme',
    resolution: '4k',
    song_start: -12,
    photos: ['ok.jpg', 42, null],
    title_line: 99,
  });
  assert.equal(state.themeKey, DEFAULT_THEME);
  assert.equal(state.resolution, DEFAULT_RESOLUTION);
  assert.equal(state.songStart, 0);
  assert.deepEqual(state.order, ['ok.jpg']);
  assert.equal(state.titleLine, DEFAULT_TITLE_LINE);
});

test('null and undefined are not a crash', () => {
  assert.equal(readState(null).themeKey, DEFAULT_THEME);
  assert.equal(readState(undefined).order.length, 0);
});

test('an empty title line is a real choice, not a missing value', () => {
  // Some families want nothing at all above the name. Falling back to the default here would
  // make that impossible to express.
  assert.equal(readState({ title_line: '' }).titleLine, '');
});

test('what is written reads back unchanged', () => {
  const settings = {
    themeKey: 'gospel',
    titleLine: 'Celebrating the life of',
    resolution: '720p',
    songStart: 22,
    order: ['a.jpg', 'b.jpg'],
    rotations: { 'a.jpg': 3 },
  };
  assert.deepEqual(readState(writeState(settings)), settings);
});

test('a fractional song start is rounded on the way to the database', () => {
  assert.equal(writeState({ songStart: 22.7, order: [] }).song_start, 23);
  assert.equal(writeState({ songStart: 0, order: [] }).song_start, 0);
});

test('a row saved before rotation existed still reads', () => {
  // The column is written straight from the browser and rows predate this field, so a
  // missing `rotations` has to mean "everything upright", not a crash.
  assert.deepEqual(readState({ photos: ['a.jpg'] }).rotations, {});
});

test('only real quarter turns survive the trip back', () => {
  assert.deepEqual(
    readState({ rotations: { keep: 3, zero: 0, tooMany: 4, negative: -1, text: 'x' } }).rotations,
    { keep: 3 }
  );
  assert.deepEqual(readState({ rotations: 'not an object' }).rotations, {});
});

test('upright photographs are not written out', () => {
  // Forty zeroes in the column would be forty pieces of nothing to read back.
  const photos = [
    { file: { name: 'a.jpg' }, rotation: 0 },
    { file: { name: 'b.jpg' }, rotation: 2 },
    { file: { name: 'c.jpg' } },
  ];
  assert.deepEqual(collectRotations(photos), { 'b.jpg': 2 });
});

test('a photograph turned upright last week comes back upright', () => {
  const picked = [{ file: { name: 'scan.jpg' } }, { file: { name: 'other.jpg' } }];
  const applied = applySavedRotations(picked, { 'scan.jpg': 1 });
  assert.equal(applied[0].rotation, 1);
  assert.equal(applied[1].rotation, undefined);
  // Untouched rows keep their identity, so React does not remount every thumbnail.
  assert.equal(applied[1], picked[1]);
});

test('no saved rotations leaves the rows exactly as they are', () => {
  const picked = [{ file: { name: 'a.jpg' } }];
  assert.equal(applySavedRotations(picked, {}), picked);
  assert.equal(applySavedRotations(picked, undefined), picked);
});

test('re-picking the folder restores the order that was arranged', () => {
  // The whole point of the column. The files come back off disk in filename order; the
  // arrangement someone spent twenty minutes on comes back from the database.
  const picked = [photo('a.jpg'), photo('b.jpg'), photo('c.jpg')];
  assert.deepEqual(names(applySavedOrder(picked, ['c.jpg', 'a.jpg', 'b.jpg'])), [
    'c.jpg',
    'a.jpg',
    'b.jpg',
  ]);
});

test('photographs added since land after the arranged ones, in their own order', () => {
  const picked = [photo('a.jpg'), photo('new1.jpg'), photo('new2.jpg'), photo('c.jpg')];
  assert.deepEqual(names(applySavedOrder(picked, ['c.jpg', 'a.jpg'])), [
    'c.jpg',
    'a.jpg',
    'new1.jpg',
    'new2.jpg',
  ]);
});

test('a name no longer in the folder is skipped, not left as a gap', () => {
  const picked = [photo('a.jpg'), photo('c.jpg')];
  assert.deepEqual(names(applySavedOrder(picked, ['c.jpg', 'deleted.jpg', 'a.jpg'])), [
    'c.jpg',
    'a.jpg',
  ]);
});

test('a duplicated name in a stale order cannot drag a photograph backwards', () => {
  const picked = [photo('a.jpg'), photo('b.jpg')];
  // 'a.jpg' appears at 0 and again at 2; first occurrence must win.
  assert.deepEqual(names(applySavedOrder(picked, ['a.jpg', 'b.jpg', 'a.jpg'])), [
    'a.jpg',
    'b.jpg',
  ]);
});

test('no saved order leaves the picked order exactly as it is', () => {
  const picked = [photo('b.jpg'), photo('a.jpg')];
  assert.equal(applySavedOrder(picked, []), picked);
  assert.equal(applySavedOrder(picked, undefined), picked);
});
