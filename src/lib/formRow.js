// Controlled React inputs cannot hold null -- React logs a warning and switches the field
// to uncontrolled halfway through editing. Postgres, meanwhile, rejects '' for a date
// column outright. So a blank column has two legal spellings depending on which side of
// the wire it is on, and every form on this app has to convert both ways.
//
// The `fields` list is what gets sent, rather than stripping id/created_at/updated_at off
// the row: naming what to include cannot go stale when a column is added later, and a
// joined relation like `clients(name)` coming back on the same row would otherwise be
// posted straight back as a column that does not exist.

export const toForm = (row, fields) => Object.fromEntries(fields.map((k) => [k, row[k] ?? '']));

export const toRow = (form, fields) =>
  Object.fromEntries(fields.map((k) => [k, form[k] === '' ? null : form[k]]));

// A save is worth making only if something changed. Field order is fixed by `fields` in
// both directions, so comparing the serialised forms is sound here.
export const isDirty = (form, row, fields) =>
  !!form && !!row && JSON.stringify(form) !== JSON.stringify(toForm(row, fields));
