import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePamphletData, pickOverrides, OVERRIDABLE } from './resolvePamphletData.js';
import { PHOTO_POSITIONS } from './photoPositions.js';

const service = {
  id: 'svc-1',
  client_id: 'cli-1',
  status: 'scheduled',
  staff_notes: 'Pallbearers: J. Whitfield',
  deceased_name: 'Margaret Anne Whitfield',
  date_of_birth: '1938-03-04',
  date_of_death: '2025-01-12',
  service_date: '2025-01-25',
  service_time: '11:00 AM',
  obituary_text: 'She trained as a schoolteacher.\n\nShe is remembered for her garden.',
  order_of_service: [{ time: '11:00', title: 'Prelude', performer: '' }],
  closing_verse: 'Do not stand at my grave and weep.',
  closing_verse_attribution: 'Mary Elizabeth Frye',
};

test('service data flows through when there are no overrides', () => {
  const d = resolvePamphletData(service, { field_overrides: {} });
  assert.equal(d.deceasedName, 'Margaret Anne Whitfield');
  assert.equal(d.serviceTime, '11:00 AM');
  assert.equal(d.closingVerse.attribution, 'Mary Elizabeth Frye');
});

test('an override wins over the service value', () => {
  const d = resolvePamphletData(service, {
    field_overrides: { obituary_text: 'A shorter obituary that fits the panel.' },
  });
  assert.deepEqual(d.obituaryText, ['A shorter obituary that fits the panel.']);
  // Everything not overridden still follows the service.
  assert.equal(d.deceasedName, 'Margaret Anne Whitfield');
});

test('overrides cannot introduce fields that are not pamphlet fields', () => {
  // The whole point of the whitelist: field_overrides is a JSON blob written straight from
  // a browser, so a key nobody designed for must not reach a template.
  const d = resolvePamphletData(service, {
    field_overrides: { status: 'completed', id: 'hijacked', staff_notes: 'leaked' },
  });
  assert.equal(d.deceasedName, 'Margaret Anne Whitfield');
  assert.equal(d.id, undefined);
  assert.equal(d.staffNotes, undefined);
  assert.deepEqual(pickOverrides({ status: 'x', id: 'y' }), {});
});

test('pickOverrides survives junk in the overrides column', () => {
  for (const junk of [null, undefined, 'a string', 42, ['an', 'array']]) {
    assert.deepEqual(pickOverrides(junk), {}, `failed on ${JSON.stringify(junk)}`);
  }
});

test('an undefined override does not blank a real service value', () => {
  const d = resolvePamphletData(service, { field_overrides: { service_time: undefined } });
  assert.equal(d.serviceTime, '11:00 AM');
});

test('an override that is deliberately empty does blank the field', () => {
  // Distinct from the case above: the key is present with an empty value, which is the
  // operator saying "print nothing here", not "follow the service".
  const d = resolvePamphletData(service, { field_overrides: { service_time: '' } });
  assert.equal(d.serviceTime, '');
});

test('obituary splits on blank lines and keeps single newlines intact', () => {
  const d = resolvePamphletData(service);
  assert.equal(d.obituaryText.length, 2);
  assert.equal(d.obituaryText[0], 'She trained as a schoolteacher.');

  const wrapped = resolvePamphletData({ obituary_text: 'One line\nstill one paragraph.' });
  assert.deepEqual(wrapped.obituaryText, ['One line\nstill one paragraph.']);
});

test('a blank obituary is an empty list, never a paragraph of nothing', () => {
  for (const blank of [null, '', '   ', '\n\n\n']) {
    assert.deepEqual(resolvePamphletData({ obituary_text: blank }).obituaryText, []);
  }
});

test('dates render as the calendar day written, not shifted by a timezone', () => {
  // new Date('2025-01-25') is UTC midnight, so anywhere behind UTC would print the 24th.
  const d = resolvePamphletData(service);
  assert.match(d.serviceDate, /25/);
  assert.match(d.serviceDate, /January/);
  assert.match(d.dob, /1938/);
  assert.match(d.dob, /March/);
  assert.doesNotMatch(d.dob, /day,/); // no weekday on birth and death dates
});

test('an empty service resolves to a blank pamphlet, never placeholder prose', () => {
  // The original template merged a fictional memorial in as a fallback, so any unset field
  // printed a stranger's life story. Blank must stay blank.
  const d = resolvePamphletData({}, { field_overrides: {} });
  assert.equal(d.deceasedName, '');
  assert.equal(d.serviceDate, '');
  assert.deepEqual(d.obituaryText, []);
  assert.deepEqual(d.orderOfService, []);
  assert.equal(d.closingVerse.text, '');
  assert.equal(d.photoUrl, null);
});

test('resolve tolerates being called with nothing at all', () => {
  const d = resolvePamphletData(undefined, undefined);
  assert.equal(d.deceasedName, '');
  assert.deepEqual(d.orderOfService, []);
});

test('a non-array order of service is ignored rather than rendered', () => {
  const d = resolvePamphletData(service, { field_overrides: { order_of_service: 'not an array' } });
  assert.deepEqual(d.orderOfService, []);
});

test('every whitelisted field is one the template can actually receive', () => {
  // Guards the whitelist against drift: adding a column here without wiring it into the
  // resolved shape would silently do nothing.
  const overrides = Object.fromEntries(OVERRIDABLE.map((k) => [k, k === 'order_of_service' ? [] : 'X']));
  const d = resolvePamphletData({}, { field_overrides: overrides });
  assert.equal(d.deceasedName, 'X');
  assert.equal(d.serviceVenue, 'X');
  assert.equal(d.officiantName, 'X');
  assert.equal(d.familyMessage, 'X');
  assert.equal(d.familySignature, 'X');
  assert.equal(d.photoUrl, 'X');
  assert.equal(d.closingVerse.text, 'X');
});

test('the photo focal point is overridable and defaults to centre', () => {
  assert.equal(resolvePamphletData({}).photoPosition, 'center');
  assert.equal(resolvePamphletData({ photo_position: 'left top' }).photoPosition, 'left top');
  const overridden = resolvePamphletData(
    { photo_position: 'center' },
    { field_overrides: { photo_position: 'right bottom' } }
  );
  assert.equal(overridden.photoPosition, 'right bottom');
});

test('text scale comes from the pamphlet and cannot be overridden', () => {
  // It is a pamphlet column, not a service one, so it must not be reachable through the
  // overrides blob -- which is the only part of this that a browser writes freely.
  assert.equal(resolvePamphletData({}, { text_scale: 0.95 }).textScale, 0.95);
  assert.equal(OVERRIDABLE.includes('text_scale'), false);
  assert.equal(resolvePamphletData({}, { field_overrides: { text_scale: 0.5 } }).textScale, 1);
});

test('a junk text scale clamps into the range the column allows', () => {
  // This value multiplies font sizes. A 0 or a NaN out of the database would render an
  // invisible pamphlet rather than a wrong one.
  for (const [input, expected] of [[0, 1], [null, 1], ['abc', 1], [undefined, 1], [5, 1.15], [0.1, 0.8], ['0.9', 0.9]]) {
    assert.equal(resolvePamphletData({}, { text_scale: input }).textScale, expected, `failed on ${String(input)}`);
  }
});

test('an unrecognised photo position falls back to centre', () => {
  // field_overrides is a browser-written jsonb blob and the nine-keyword CHECK constrains
  // services.photo_position, not the blob. An unchecked value here reaches the CSS
  // object-position property and can push the portrait clean out of the cover circle.
  for (const junk of ['999px 999px', 'url(x)', '', null, 42, 'left', 'top left']) {
    assert.equal(
      resolvePamphletData({}, { field_overrides: { photo_position: junk } }).photoPosition,
      'center',
      `failed on ${JSON.stringify(junk)}`
    );
  }
});

test('every position the control offers is one resolve accepts', () => {
  // The grid, the column's CHECK and this validation are three lists that must agree.
  for (const pos of PHOTO_POSITIONS) {
    assert.equal(resolvePamphletData({ photo_position: pos }).photoPosition, pos);
  }
});
