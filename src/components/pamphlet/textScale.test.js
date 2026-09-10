import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEXT_SCALES, nextTextScale } from './textScale.js';

test('steps down through the offered sizes and stops at the floor', () => {
  assert.equal(nextTextScale(1), 0.95);
  assert.equal(nextTextScale(0.95), 0.9);
  assert.equal(nextTextScale(0.85), 0.8);
  // The floor is the floor: no step exists below it, which is what ends the fit search.
  assert.equal(nextTextScale(0.8), undefined);
});

test('never steps upwards, including from a scale that is not an offered size', () => {
  // A value written straight into the database, between two steps.
  assert.equal(nextTextScale(0.92), 0.9);
  assert.equal(nextTextScale(1.15), 1);
  // Below the floor there is nowhere to go, rather than back up onto the list.
  assert.equal(nextTextScale(0.7), undefined);
});

test('the list is strictly decreasing, so a step search terminates', () => {
  for (let i = 1; i < TEXT_SCALES.length; i++) assert.ok(TEXT_SCALES[i] < TEXT_SCALES[i - 1]);
  // The floor may not sink below what pamphlets_text_scale_check allows.
  assert.ok(TEXT_SCALES.at(-1) >= 0.8);
});
