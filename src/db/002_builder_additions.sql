-- Builder additions: photo focal point, and a per-pamphlet text scale.
--
-- A separate file rather than an edit to schema.sql, which says so in its own header: that
-- file's tables are `if not exists`, so a second run would never apply a new column.
-- Run this after schema.sql. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- services.photo_position
-- ---------------------------------------------------------------------------
-- A CSS object-position keyword pair. The cover crops a portrait to a 62mm circle with
-- object-fit: cover, which centre-crops -- fine for most photographs and wrong for the ones
-- where the subject is off to one side or the head is near the top of the frame. This moves
-- the crop instead of adding a cropping tool: nine keywords against a whole editing UI.
--
-- Constrained to the nine grid positions the control offers. Free text here would reach a
-- CSS property straight from the database, and the column is the last place to check it.

alter table funeral.services
  add column if not exists photo_position text not null default 'center';

alter table funeral.services
  drop constraint if exists services_photo_position_check;

alter table funeral.services
  add constraint services_photo_position_check check (photo_position in (
    'left top',    'center top',    'right top',
    'left center', 'center',        'right center',
    'left bottom', 'center bottom', 'right bottom'
  ));

-- ---------------------------------------------------------------------------
-- pamphlets.text_scale
-- ---------------------------------------------------------------------------
-- The fix for an obituary that runs past its panel when the family will not cut a word of
-- it. Multiplies the panel's type sizes; the editor offers 100% / 95% / 90%.
--
-- The bounds are not arbitrary. Below about 0.9 the 11px order-of-service times and the
-- 10.5px eyebrows stop being comfortably readable in print for the older mourners who make
-- up most of a congregation, and shrinking type is the wrong answer past that point --
-- shortening the obituary is. Above 1.15 nothing fits at all.
--
-- On the pamphlet, not the service: it is a typesetting decision for one printed artifact,
-- not a fact about the person. This is also why it is not in resolvePamphletData's
-- OVERRIDABLE list, which is service columns only.

alter table funeral.pamphlets
  add column if not exists text_scale numeric not null default 1;

alter table funeral.pamphlets
  drop constraint if exists pamphlets_text_scale_check;

alter table funeral.pamphlets
  add constraint pamphlets_text_scale_check check (text_scale between 0.8 and 1.15);
