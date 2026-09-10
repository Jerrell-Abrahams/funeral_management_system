import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overflowLines } from './usePanelOverflow.js';

test('converts pixels of overflow into whole lines, rounding up', () => {
  const line = 12.5 * 1.75; // 21.875px
  assert.equal(overflowLines(line * 4), 4);
  // Two thirds of a line still means a line gets cut off the bottom.
  assert.equal(overflowLines(line * 3.2), 4);
});

test('any overflow at all is at least one line', () => {
  // Reporting "0 lines past the panel" would read as "this fits", which is the opposite of
  // what a positive overflow means.
  assert.equal(overflowLines(2), 1);
  assert.equal(overflowLines(0.5), 1);
});

test('a smaller text scale means more lines fit in the same overflow', () => {
  const px = 12.5 * 1.75 * 4;
  assert.equal(overflowLines(px, 1), 4);
  assert.equal(overflowLines(px, 0.9), 5, 'at 90% the lines are shorter, so more of them overflow');
});
