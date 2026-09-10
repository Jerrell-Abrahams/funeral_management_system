-- Slideshow additions: the arrangement of a memorial slideshow, so a sitting survives the
-- tab closing.
--
-- A separate file rather than an edit to schema.sql, which says so in its own header: that
-- file's tables are `if not exists`, so a second run would never apply a new column.
-- Run this after schema.sql. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- services.slideshow_state
-- ---------------------------------------------------------------------------
-- The slideshow maker deliberately stores no files. Photographs are read from the operator's
-- own disk, drawn, encoded to an mp4 and forgotten -- no bucket, no storage policy, no
-- orphaned objects to clean up when a service is deleted.
--
-- What that cost, before this column, was everything *around* the files: the theme, the
-- running order someone spent twenty minutes dragging into place, where the song starts.
-- Close the tab and a whole sitting was gone. This is the smallest thing that fixes it --
-- one JSON object, no files, no bucket:
--
--   {
--     "theme": "gospel",
--     "title_line": "Celebrating the life of",
--     "resolution": "1080p",
--     "song_start": 22,
--     "photos": ["IMG_0412.jpg", "IMG_0398.jpg", "wedding.jpg"]
--   }
--
-- `photos` is filenames, not paths and not content. Re-opening the page cannot conjure the
-- files back -- the operator re-picks the folder in one go -- but the moment they do, the
-- order they arranged is applied by name. That is the whole trick: the expensive part of the
-- work was never the picking, it was the arranging.
--
-- The typeof check is a real guard, not decoration: the browser writes this column directly
-- through PostgREST, so the column is the last place the shape can be pinned.

alter table funeral.services
  add column if not exists slideshow_state jsonb not null default '{}'::jsonb;

alter table funeral.services
  drop constraint if exists services_slideshow_state_check;

alter table funeral.services
  add constraint services_slideshow_state_check
  check (jsonb_typeof(slideshow_state) = 'object');
