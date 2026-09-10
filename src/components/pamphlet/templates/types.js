/**
 * The shape every pamphlet template accepts. Defined once here so switching templates is a
 * pure swap of which component renders -- no data remapping, no template-specific fields
 * leaking into the form. A template that cannot display a field ignores it.
 *
 * Produced only by resolvePamphletData(). Nothing else builds this object.
 *
 * Every string field is a string, never null: a template renders what it is given, and
 * deciding what "missing" looks like is resolve's job, not each template's.
 *
 * @typedef {object} OrderItem
 * @property {string} [time]       "11:00"
 * @property {string} title        "Hymn — Amazing Grace"
 * @property {string} [performer]  "Congregation"
 *
 * @typedef {object} PamphletData
 * @property {string} deceasedName
 * @property {string} dob            "4 March 1938" -- no weekday
 * @property {string} dod
 * @property {string|null} photoUrl
 * @property {string} photoPosition CSS object-position keywords, e.g. "left top"
 * @property {number} textScale     multiplies the interior panels' flowing copy, 0.8-1.15
 * @property {string} serviceDate    long form
 * @property {string} serviceTime    as typed: "11:00 AM", "Midday"
 * @property {string} serviceVenue
 * @property {string} officiantName
 * @property {string[]} obituaryText paragraphs, already split on blank lines
 * @property {OrderItem[]} orderOfService
 * @property {string} familyMessage
 * @property {{ text: string, attribution: string }} closingVerse
 * @property {string} familySignature
 */

export {};
