import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MM, SHEET_W, SHEET_H } from './sheet.js';

test('the sheet constants describe A4 landscape at CSS 96dpi', () => {
  // If these drift from the stylesheet's 297mm x 210mm, every preview silently renders at
  // the wrong scale -- and the pamphlet on screen stops matching the one that prints.
  assert.equal(SHEET_W / MM, 297);
  assert.equal(SHEET_H / MM, 210);
  assert.ok(Math.abs(SHEET_W - 1122.5) < 0.5, `expected ~1122.5px, got ${SHEET_W}`);
});

test('the sheet is landscape', () => {
  assert.ok(SHEET_W > SHEET_H);
});

test('an inch is 96 CSS pixels', () => {
  assert.equal(25.4 * MM, 96);
});
