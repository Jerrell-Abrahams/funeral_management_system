import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeFiles } from './dedupe.js';

// Blob has .size and .arrayBuffer(), which is everything dedupeFiles touches on a File.
const file = (contents) => Object.assign(new Blob([contents]), { name: contents });
const names = (files) => files.map((f) => f.name);

test('everything unique is kept, in order', async () => {
  const existing = [file('a')];
  const incoming = [file('b'), file('c')];
  assert.deepEqual(names(await dedupeFiles(existing, incoming)), ['b', 'c']);
});

test('a photograph already in the list is not added again', async () => {
  const existing = [file('portrait')];
  const incoming = [file('portrait'), file('garden')];
  assert.deepEqual(names(await dedupeFiles(existing, incoming)), ['garden']);
});

test('the same photograph twice in one batch is added once', async () => {
  const incoming = [file('wedding'), file('wedding'), file('wedding')];
  const kept = await dedupeFiles([], incoming);
  assert.equal(kept.length, 1);
  assert.equal(kept[0], incoming[0], 'the first copy is the one kept');
});

test('same length, different bytes is not a duplicate', async () => {
  // The whole point of hashing rather than trusting the size: two photographs can easily
  // come off a phone at exactly the same byte count.
  const kept = await dedupeFiles([file('aaaa')], [file('bbbb')]);
  assert.equal(kept.length, 1);
});

test('a size nobody else shares is never read', async () => {
  const read = [];
  const spy = async (f) => {
    read.push(f.name);
    return f.name;
  };
  // 'aa' and 'bb' collide on size and must be hashed; 'ccc' is alone at its size.
  await dedupeFiles([file('aa')], [file('bb'), file('ccc')], spy);
  assert.deepEqual(read.sort(), ['aa', 'bb']);
});

test('an empty batch is not an error', async () => {
  assert.deepEqual(await dedupeFiles([file('a')], []), []);
  assert.deepEqual(await dedupeFiles([], []), []);
});
