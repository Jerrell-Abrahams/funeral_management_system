import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staffCheck } from './staffCheck.js';

const sessionFor = (id) => ({ user: { id } });

test('the first auth event looks the staff flag up', () => {
  assert.deepEqual(staffCheck(null, sessionFor('abc')), { action: 'recheck', userId: 'abc' });
});

test('a repeat event for the same user changes nothing', () => {
  // The regression this file exists for. supabase-js fires SIGNED_IN / TOKEN_REFRESHED every
  // time the tab regains focus; blanking the staff flag here flips `loading` back to true,
  // which remounts the whole routed tree and wipes every page's local state.
  assert.deepEqual(staffCheck('abc', sessionFor('abc')), { action: 'keep' });
});

test('a different user is looked up again', () => {
  assert.deepEqual(staffCheck('abc', sessionFor('xyz')), { action: 'recheck', userId: 'xyz' });
});

test('signing out clears the flag rather than leaving the last user staff', () => {
  assert.deepEqual(staffCheck('abc', null), { action: 'clear' });
  assert.deepEqual(staffCheck('abc', undefined), { action: 'clear' });
});

test('a session with no user is not staff', () => {
  assert.deepEqual(staffCheck('abc', {}), { action: 'clear' });
  assert.deepEqual(staffCheck('abc', { user: {} }), { action: 'clear' });
});
