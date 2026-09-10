import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD_ORDER, CLOSING_VERSES } from './presets.js';
import { resolvePamphletData } from './resolvePamphletData.js';

test('the standard order is made of well-formed order items', () => {
  // These go straight into services.order_of_service, whose jsonb check requires an array,
  // and straight into the template, which reads exactly these three keys.
  assert.ok(STANDARD_ORDER.length > 0);
  for (const item of STANDARD_ORDER) {
    assert.deepEqual(Object.keys(item).sort(), ['performer', 'time', 'title']);
    assert.ok(item.title.trim(), 'every item needs a title -- it is the only required field');
    assert.match(item.time, /^\d{1,2}:\d{2}$/, `"${item.time}" is not a time the template can set`);
  }
});

test('the standard order survives a round trip through resolve', () => {
  const d = resolvePamphletData({ order_of_service: STANDARD_ORDER });
  assert.equal(d.orderOfService.length, STANDARD_ORDER.length);
  assert.equal(d.orderOfService[0].title, 'Prelude & Gathering');
});

test('the standard order runs forwards in time', () => {
  // A preset that lists the benediction before the welcome would be worse than no preset.
  const minutes = STANDARD_ORDER.map((i) => {
    const [h, m] = i.time.split(':').map(Number);
    return h * 60 + m;
  });
  for (let i = 1; i < minutes.length; i++) {
    assert.ok(minutes[i] > minutes[i - 1], `item ${i + 1} is not after item ${i}`);
  }
});

test('every closing verse carries a non-empty attribution', () => {
  // The attribution is half the reason the library exists: a misattributed verse reaches a
  // hundred printed copies and is spotted by the one person you least want spotting it.
  assert.ok(CLOSING_VERSES.length >= 4);
  for (const v of CLOSING_VERSES) {
    assert.ok(v.id && v.label, 'a verse needs an id and a label for the picker');
    assert.ok(v.text.trim().length > 20, `"${v.label}" has suspiciously little text`);
    assert.ok(v.attribution.trim(), `"${v.label}" has no attribution`);
  }
});

test('verse ids are unique', () => {
  // They key the Select; a duplicate would make one verse unpickable.
  const ids = CLOSING_VERSES.map((v) => v.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('a chosen verse lands in the pamphlet exactly as written', () => {
  const verse = CLOSING_VERSES[0];
  const d = resolvePamphletData({
    closing_verse: verse.text,
    closing_verse_attribution: verse.attribution,
  });
  assert.equal(d.closingVerse.text, verse.text);
  assert.equal(d.closingVerse.attribution, 'Mary Elizabeth Frye');
});
