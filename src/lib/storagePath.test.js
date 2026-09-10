import { test } from 'node:test';
import assert from 'node:assert/strict';
import { objectPathFromUrl } from './storagePath.js';

const BUCKET = 'funeral-photos';
const base = 'https://khkjzsddztzaofbnrkue.supabase.co/storage/v1/object/public/funeral-photos/';

test('pulls the object path out of a public URL', () => {
  assert.equal(objectPathFromUrl(base + 'svc-1/portrait.jpg', BUCKET), 'svc-1/portrait.jpg');
});

test('drops a query string or fragment', () => {
  // A cache-busted or signed URL would otherwise delete nothing and report success.
  assert.equal(objectPathFromUrl(base + 'svc-1/a.jpg?t=123', BUCKET), 'svc-1/a.jpg');
  assert.equal(objectPathFromUrl(base + 'svc-1/a.jpg#x', BUCKET), 'svc-1/a.jpg');
});

test('decodes escaped characters in the filename', () => {
  assert.equal(objectPathFromUrl(base + 'svc-1/mary%20anne.jpg', BUCKET), 'svc-1/mary anne.jpg');
});

test('returns null rather than a wrong path for anything unexpected', () => {
  // Returning a bad path here would issue a delete against some other object.
  for (const bad of [null, undefined, '', 42, 'https://example.com/photo.jpg', base]) {
    assert.equal(objectPathFromUrl(bad, BUCKET), null, `failed on ${String(bad)}`);
  }
});

test('does not match a different bucket', () => {
  const other = 'https://x.supabase.co/storage/v1/object/public/other-bucket/svc-1/a.jpg';
  assert.equal(objectPathFromUrl(other, BUCKET), null);
});
