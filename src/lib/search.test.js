import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matches } from './search.js';

test('an empty query matches everything', () => {
  // The filter is always applied; with an empty box it must not hide the whole list.
  for (const q of ['', '   ', null, undefined]) {
    assert.equal(matches(q, 'Margaret Whitfield'), true, `failed on ${String(q)}`);
  }
});

test('matches case-insensitively on a partial word', () => {
  assert.equal(matches('whit', 'Margaret Whitfield'), true);
  assert.equal(matches('WHITFIELD', 'Margaret Whitfield'), true);
  assert.equal(matches('argaret', 'Margaret Whitfield'), true);
});

test('searches across every field it is given', () => {
  assert.equal(matches('james', 'Margaret Whitfield', 'James Whitfield'), true);
  assert.equal(matches('nobody', 'Margaret Whitfield', 'James Whitfield'), false);
});

test('null and missing fields do not throw', () => {
  // Every optional column on a client can be null, and a search must not blow up the page.
  assert.equal(matches('x', null, undefined, ''), false);
  assert.equal(matches('x', null, 'xylophone'), true);
});

test('surrounding whitespace in the query is ignored', () => {
  assert.equal(matches('  whit  ', 'Margaret Whitfield'), true);
});
