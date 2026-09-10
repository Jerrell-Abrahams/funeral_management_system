// The nine object-position keywords, in the reading order of the grid they represent, so
// the array IS the layout of the control.
//
// Shared rather than duplicated because there are three consumers and they must not
// disagree: the grid in PhotoUploader, the CHECK constraint's list in
// 002_builder_additions.sql, and the validation in resolvePamphletData. The column
// constrains services.photo_position, but field_overrides is a browser-written jsonb blob
// whose only guard is `jsonb_typeof(...) = 'object'` -- so the override path needs its own
// check, and this is the list it checks against.
export const PHOTO_POSITIONS = [
  'left top', 'center top', 'right top',
  'left center', 'center', 'right center',
  'left bottom', 'center bottom', 'right bottom',
];

export const isPhotoPosition = (value) => PHOTO_POSITIONS.includes(value);
