-- Sample data, for looking at the app before real families are in it.
--
-- Run after schema.sql, in the Supabase SQL Editor. Safe to run more than once: every
-- insert is keyed on a fixed uuid and does nothing if the row is already there.
--
-- It is deliberately two services, not one, because they exercise opposite halves of the
-- interface:
--
--   Margaret Whitfield  -- complete. Every pamphlet field filled, seven order-of-service
--                          items, and a pamphlet carrying an override. This is the one to
--                          print and fold.
--   Aletta Fourie       -- barely started. No dates, no obituary, no order of service, so
--                          the preview shows the dotted "unset" rules and the service list
--                          shows a `planning` status. This is the one that proves nothing
--                          invents content to fill a gap.
--
-- Remove it all again with the DELETE at the bottom of this file.

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------

insert into funeral.clients (id, name, phone, email, relationship_to_deceased, address, notes)
values
  ('11111111-1111-4111-8111-111111111111',
   'James Whitfield', '082 555 0114', 'james.whitfield@example.com', 'Son',
   '14 Cedar Lane, Millbrook',
   'SAMPLE DATA. Prefers to be phoned rather than emailed. Two sisters, both travelling in.'),
  ('22222222-2222-4222-8222-222222222222',
   'Pieter Fourie', '083 555 0192', null, 'Husband', null,
   'SAMPLE DATA. First call taken 20 August, still deciding on burial or cremation.')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Service one: complete, ready to print
-- ---------------------------------------------------------------------------
-- The order of service is a jsonb array on the row rather than its own table -- the only
-- write the app ever makes is "replace the whole ordered list", which is what this is.

insert into funeral.services (
  id, client_id, deceased_name, date_of_birth, date_of_death,
  service_date, service_time, service_venue, officiant_name, staff_notes,
  obituary_text, family_message, closing_verse, closing_verse_attribution,
  family_signature, order_of_service, status
)
values (
  '33333333-3333-4333-8333-333333333333',
  '11111111-1111-4111-8111-111111111111',
  'Margaret Anne Whitfield',
  '1938-03-04',
  '2025-01-12',
  '2025-01-25',
  '11:00 AM',
  'Hillside Chapel, 214 Cedar Lane',
  'Rev. Thomas Ainsley',
  'Pallbearers: James Whitfield, Daniel Whitfield, T. Adams, M. Reed. Organist: Sylvia Coetzee.',
  -- Two paragraphs separated by a blank line, which is how the renderer splits them.
  E'Margaret Anne Whitfield was born in Millbrook and spent most of her life within a few miles of the house her father built. She trained as a schoolteacher and spent thirty-one years teaching third grade, a job she considered the only one she ever wanted.\n\nShe is remembered for her garden, her Sunday dinners, and her refusal to let anyone leave her house hungry. She is survived by her three children, seven grandchildren, and two great-grandchildren, all of whom she knew by their footsteps on the porch.',
  'The family wishes to thank everyone for the kindness, meals, and quiet company offered in these past weeks. It has meant more than words can carry.',
  'Do not stand at my grave and weep, I am not there, I do not sleep.',
  'Mary Elizabeth Frye',
  'The Whitfield Family',
  '[
    {"time": "11:00", "title": "Prelude & Gathering",            "performer": ""},
    {"time": "11:10", "title": "Welcome",                        "performer": "Rev. Thomas Ainsley"},
    {"time": "11:15", "title": "Hymn — Amazing Grace",           "performer": "Congregation"},
    {"time": "11:25", "title": "Reading — Psalm 23",             "performer": "James Whitfield"},
    {"time": "11:35", "title": "Reflections",                    "performer": "Family & Friends"},
    {"time": "11:50", "title": "Closing Hymn — Abide With Me",   "performer": "Congregation"},
    {"time": "12:00", "title": "Benediction",                    "performer": "Rev. Thomas Ainsley"}
  ]'::jsonb,
  'scheduled'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Service two: just taken, almost nothing known
-- ---------------------------------------------------------------------------

insert into funeral.services (id, client_id, deceased_name, date_of_death, status)
values (
  '44444444-4444-4444-8444-444444444444',
  '22222222-2222-4222-8222-222222222222',
  'Aletta Fourie',
  '2025-08-18',
  'planning'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- A pamphlet, with one field diverged from its service
-- ---------------------------------------------------------------------------
-- This is the part worth actually looking at. The pamphlet stores no copy of the service --
-- only the one field somebody shortened to fit the panel. Open it in the builder and the
-- obituary shows "Edited for this pamphlet" with a link back; every other field still
-- follows the service, so editing the service updates the pamphlet too.
--
-- Try it: change the venue on the service page, then reopen the pamphlet. The venue moves.
-- The obituary does not.

insert into funeral.pamphlets (id, service_id, template_id, field_overrides)
values (
  '55555555-5555-4555-8555-555555555555',
  '33333333-3333-4333-8333-333333333333',
  'classic-bifold',
  jsonb_build_object(
    'obituary_text',
    E'Margaret Anne Whitfield was born in Millbrook and trained as a schoolteacher, spending thirty-one years teaching third grade — the only job she ever wanted.\n\nShe is remembered for her garden, her Sunday dinners, and her refusal to let anyone leave her house hungry.'
  )
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Removing it again
-- ---------------------------------------------------------------------------
-- Services cascade to their pamphlets; clients are ON DELETE RESTRICT, so they have to go
-- last. That ordering is the same rule the Clients page surfaces as "This client still has
-- services".
--
--   delete from funeral.services where id in (
--     '33333333-3333-4333-8333-333333333333',
--     '44444444-4444-4444-8444-444444444444');
--   delete from funeral.clients where id in (
--     '11111111-1111-4111-8111-111111111111',
--     '22222222-2222-4222-8222-222222222222');
