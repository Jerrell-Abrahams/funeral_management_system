import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHOTO_POSITIONS, isPhotoPosition } from './photoPositions.js';

test('there are nine positions, one per grid cell', () => {
  assert.equal(PHOTO_POSITIONS.length, 9);
  assert.equal(new Set(PHOTO_POSITIONS).size, 9);
});

test('the list matches the column CHECK constraint exactly', () => {
  // Three copies of this list exist -- the control, this module, and the SQL. If the SQL
  // is narrower than the UI, a click writes a value the database rejects.
  const sql = readFileSync(new URL('../../db/002_builder_additions.sql', import.meta.url), 'utf8');
  const block = sql.slice(sql.indexOf('services_photo_position_check'));
  for (const pos of PHOTO_POSITIONS) {
    assert.ok(block.includes(`'${pos}'`), `${pos} is offered by the UI but not allowed by the column`);
  }
});

test('isPhotoPosition rejects anything not on the list', () => {
  assert.equal(isPhotoPosition('center'), true);
  for (const junk of ['top', 'left', '50% 50%', '', null, undefined, 0]) {
    assert.equal(isPhotoPosition(junk), false, `accepted ${JSON.stringify(junk)}`);
  }
});
