import { longDay, mediumDay } from '../../lib/format.js';
import { isPhotoPosition } from './photoPositions.js'; // .js is required: this module is imported by a node --test file

/**
 * The single merge function. Both the on-screen preview and anything that later prints
 * must go through this and nothing else -- two implementations that drift is how a
 * pamphlet comes off the printer different from what was approved on screen.
 *
 * A pamphlet never copies service data. It stores only the fields the operator changed
 * for this pamphlet alone, so editing the service still updates every pamphlet drawn from
 * it, while a pamphlet can hold a shortened obituary that fits the panel.
 *
 * Merging happens at the COLUMN level, before any formatting: an override for
 * `obituary_text` is the same plain text the column holds, so the paragraph splitting and
 * date formatting below run exactly once, on whichever value won.
 */

// The whitelist. `field_overrides` is a JSON blob written straight from a browser into the
// database, so what comes back out is only ever read through this list -- a key that is
// not a real pamphlet field cannot reach a template no matter what is stored.
//
// Note what is absent: id, client_id, status, staff_notes, timestamps. None of them appear
// on a pamphlet, so none of them are overridable.
export const OVERRIDABLE = [
  'deceased_name',
  'date_of_birth',
  'date_of_death',
  'photo_url',
  'photo_position',
  'service_date',
  'service_time',
  'service_venue',
  'officiant_name',
  'obituary_text',
  'family_message',
  'closing_verse',
  'closing_verse_attribution',
  'family_signature',
  'order_of_service',
];

export function pickOverrides(overrides) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) return {};
  // `undefined` is skipped rather than kept: spread would let it win over a real service
  // value and blank the field, which is not what an absent override means.
  return Object.fromEntries(
    OVERRIDABLE.filter((k) => k in overrides && overrides[k] !== undefined).map((k) => [k, overrides[k]])
  );
}

// Obituaries are typed as prose with blank lines between paragraphs. Single newlines are
// left alone -- someone breaking a line mid-sentence meant to.
const paragraphs = (text) =>
  String(text || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

const clampScale = (value) => {
  const n = Number(value);
  // `n > 0` rather than just finite: the column is `not null default 1` with a check, so a
  // zero cannot legitimately exist, and reading one as "shrink to the 0.8 floor" would
  // render a deliberate-looking typesetting choice nobody made. Absent means 1.
  return n > 0 && Number.isFinite(n) ? Math.min(1.15, Math.max(0.8, n)) : 1;
};

/**
 * @param {object} service  a row from funeral.services
 * @param {object} [pamphlet]  a row from funeral.pamphlets
 * @returns {import('./templates/types').PamphletData}
 */
export function resolvePamphletData(service, pamphlet) {
  const merged = { ...(service || {}), ...pickOverrides(pamphlet?.field_overrides) };

  return {
    deceasedName: merged.deceased_name || '',
    dob: mediumDay(merged.date_of_birth),
    dod: mediumDay(merged.date_of_death),
    photoUrl: merged.photo_url || null,
    // The column has a CHECK constraint, but this value can also arrive through
    // field_overrides -- a browser-written jsonb blob the constraint does not cover. An
    // unchecked string here reaches the CSS object-position property and can push the
    // portrait clean out of the 62mm cover circle on a hundred printed copies.
    photoPosition: isPhotoPosition(merged.photo_position) ? merged.photo_position : 'center',
    serviceDate: longDay(merged.service_date),
    serviceTime: merged.service_time || '',
    serviceVenue: merged.service_venue || '',
    officiantName: merged.officiant_name || '',
    obituaryText: paragraphs(merged.obituary_text),
    // Defended rather than trusted: the column has a jsonb_typeof array check, but this
    // value can also arrive from an override blob.
    orderOfService: Array.isArray(merged.order_of_service) ? merged.order_of_service : [],
    familyMessage: merged.family_message || '',
    closingVerse: {
      text: merged.closing_verse || '',
      attribution: merged.closing_verse_attribution || '',
    },
    familySignature: merged.family_signature || '',
    // Not merged and not overridable: text_scale is a pamphlet column, a typesetting
    // decision for one printed artifact rather than a fact about the person. Coerced and
    // clamped to the same range the column's check constraint allows, so a bad value
    // cannot reach the stylesheet as a font-size multiplier.
    textScale: clampScale(pamphlet?.text_scale),
  };
}
