import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toForm, toRow, isDirty } from './formRow.js';

const FIELDS = ['deceased_name', 'service_date', 'obituary_text'];

test('toForm turns null and undefined columns into empty strings', () => {
  const row = { deceased_name: 'Margaret Whitfield', service_date: null, id: 'abc' };
  assert.deepEqual(toForm(row, FIELDS), {
    deceased_name: 'Margaret Whitfield',
    service_date: '',
    obituary_text: '',
  });
});

test('toForm drops columns that are not in the field list', () => {
  // The joined `clients(name)` relation rides back on the same row. Posting it again would
  // be an update to a column that does not exist.
  const row = { deceased_name: 'M. Whitfield', clients: { name: 'James' }, updated_at: 'x' };
  assert.deepEqual(Object.keys(toForm(row, FIELDS)), FIELDS);
});

test('toRow turns empty strings back into null', () => {
  // The one that matters: '' sent to a Postgres date column fails the whole update, so a
  // service whose date was cleared could never be saved again.
  const form = { deceased_name: 'M. Whitfield', service_date: '', obituary_text: '' };
  assert.deepEqual(toRow(form, FIELDS), {
    deceased_name: 'M. Whitfield',
    service_date: null,
    obituary_text: null,
  });
});

test('toForm and toRow round-trip a row without changing it', () => {
  const row = { deceased_name: 'M. Whitfield', service_date: '2025-01-25', obituary_text: null };
  assert.deepEqual(toRow(toForm(row, FIELDS), FIELDS), {
    deceased_name: 'M. Whitfield',
    service_date: '2025-01-25',
    obituary_text: null,
  });
});

test('isDirty is false for an untouched form and true after an edit', () => {
  const row = { deceased_name: 'M. Whitfield', service_date: null, obituary_text: null };
  const form = toForm(row, FIELDS);
  assert.equal(isDirty(form, row, FIELDS), false);
  assert.equal(isDirty({ ...form, obituary_text: 'She trained as a teacher.' }, row, FIELDS), true);
});

test('isDirty does not fire on the null-to-empty-string conversion alone', () => {
  // Loading a row with blank columns must not present as unsaved changes -- otherwise the
  // Save button is lit on every service that has not been filled in yet, and the
  // navigate-away warning in the pamphlet builder fires on a page nobody touched.
  const row = { deceased_name: 'M. Whitfield', service_date: null, obituary_text: undefined };
  assert.equal(isDirty(toForm(row, FIELDS), row, FIELDS), false);
});
