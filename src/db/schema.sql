-- Funeral services admin schema.
-- Run this against your Supabase project's Postgres database (SQL Editor).
--
-- Everything lives in a `funeral` schema rather than `public`, because this project is
-- shared with another application that owns tables there. Two consequences you have to
-- act on, both outside this file:
--
--   1. Dashboard -> Project Settings -> API -> Exposed schemas: add `funeral`.
--      PostgREST only serves schemas on that list. Without it every query 404s.
--   2. Add yourself to funeral.staff -- see the snippet at the bottom of this file.
--      Nothing in the app is readable until you do.
--
-- Re-runnable: policies are dropped before they are created, because Postgres has no
-- `create policy if not exists`. Tables are `if not exists`, so a second run will not drop
-- data -- but it will not alter an existing column either. Column changes go in a new file
-- alongside this one.

create schema if not exists funeral;

-- ---------------------------------------------------------------------------
-- Who is allowed in
-- ---------------------------------------------------------------------------
-- A shared Supabase project means a shared auth.users. Anyone who can sign into the other
-- application on this project is `authenticated` here too, so `to authenticated` on its
-- own would hand them every family's phone number and every obituary. Membership of this
-- table is the actual boundary; the role only says "signed in as somebody".

create table if not exists funeral.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz not null default now()
);

-- SECURITY DEFINER is load-bearing, not decoration. Called from inside a policy on a table
-- it also has to read, an INVOKER function would re-enter that policy and recurse forever.
-- Running as the owner sidesteps RLS on funeral.staff and terminates.
-- search_path is pinned because a SECURITY DEFINER function without one is how a
-- privilege-escalation bug gets written.
create or replace function funeral.is_staff()
returns boolean
language sql
security definer
stable
set search_path = funeral, public
as $$
  select exists (select 1 from funeral.staff where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
-- A trigger rather than the client passing updated_at on every write. The pamphlet builder
-- autosaves on an 800ms debounce, so that would be one more thing to remember on the
-- hottest write path in the app -- and forgetting it once leaves a row quietly claiming it
-- was last touched days ago.

create or replace function funeral.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- clients -- the family member handling the arrangements
-- ---------------------------------------------------------------------------

create table if not exists funeral.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  address text,
  relationship_to_deceased text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- services -- one funeral or memorial for one deceased person
-- ---------------------------------------------------------------------------

create table if not exists funeral.services (
  id uuid primary key default gen_random_uuid(),

  -- restrict, not cascade: deleting a client who still has services would take their
  -- records with them. Postgres raises a foreign-key violation, supabase-js surfaces it,
  -- and ClientDetail turns code 23503 into "This client still has services" -- the 409 the
  -- original spec wanted, enforced one layer lower where it cannot be bypassed or raced.
  client_id uuid not null references funeral.clients(id) on delete restrict,

  deceased_name text not null,
  date_of_birth date,
  date_of_death date,
  photo_url text,

  service_date date,
  -- Text, not `time`: this is printed as written ("11:00 AM", "Midday") and the pamphlet
  -- is its only consumer. Nothing sorts or computes on it.
  service_time text,
  service_venue text,
  officiant_name text,

  -- The staff table and its join table were cut from the spec. Nothing queries "which
  -- services did this person officiate", so until something does this is a note:
  -- "Pallbearers: J. Whitfield, T. Adams. Organist: M. Reed."
  staff_notes text,

  -- Plain text; paragraphs split on a blank line at render time.
  obituary_text text,
  family_message text,
  closing_verse text,
  closing_verse_attribution text,
  family_signature text,

  -- Was its own table with a position column. The only write the spec ever described was
  -- "replace the whole ordered array in one call", which is what a JSON column already is.
  --   [{ "time": "11:00", "title": "Hymn — Amazing Grace", "performer": "Congregation" }]
  -- The typeof check is a real guard: the browser writes this column directly, so the
  -- shape is worth pinning at the boundary that cannot be skipped.
  order_of_service jsonb not null default '[]'::jsonb
    check (jsonb_typeof(order_of_service) = 'array'),

  -- planning  = still gathering details
  -- scheduled = date, time and venue are settled
  -- completed = the service has taken place
  status text not null default 'planning'
    check (status in ('planning', 'scheduled', 'completed')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists services_client_id_idx on funeral.services (client_id);
-- The list is ordered by service date, most recent first; undated services are still being
-- planned and sort last.
create index if not exists services_service_date_idx on funeral.services (service_date desc nulls last);

-- ---------------------------------------------------------------------------
-- pamphlets -- a printable program generated from a service
-- ---------------------------------------------------------------------------
-- A pamphlet never copies service data. It stores the template and whatever the operator
-- changed for this pamphlet alone; the two are merged at render time by
-- resolvePamphletData(). Editing the service updates every pamphlet drawn from it, while a
-- pamphlet can still hold a shortened obituary that fits the panel.

create table if not exists funeral.pamphlets (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references funeral.services(id) on delete cascade,

  template_id text not null default 'classic-bifold'
    check (template_id in ('classic-bifold')),

  field_overrides jsonb not null default '{}'::jsonb
    check (jsonb_typeof(field_overrides) = 'object'),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pamphlets_service_id_idx on funeral.pamphlets (service_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

drop trigger if exists clients_set_updated_at on funeral.clients;
create trigger clients_set_updated_at
  before update on funeral.clients
  for each row execute function funeral.set_updated_at();

drop trigger if exists services_set_updated_at on funeral.services;
create trigger services_set_updated_at
  before update on funeral.services
  for each row execute function funeral.set_updated_at();

drop trigger if exists pamphlets_set_updated_at on funeral.pamphlets;
create trigger pamphlets_set_updated_at
  before update on funeral.pamphlets
  for each row execute function funeral.set_updated_at();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
-- Supabase's default privileges cover `public` only; a new schema has to be granted
-- explicitly or PostgREST cannot see the tables at all. RLS below is what actually decides
-- who reads what -- these grants only make the tables reachable.

grant usage on schema funeral to anon, authenticated, service_role;
grant all on all tables in schema funeral to anon, authenticated, service_role;
grant execute on all functions in schema funeral to anon, authenticated, service_role;
alter default privileges in schema funeral grant all on tables to anon, authenticated, service_role;
alter default privileges in schema funeral grant execute on functions to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
-- Every policy is funeral.is_staff(), never `to authenticated`. On a shared project those
-- two are very different statements: one means "on the staff list", the other means
-- "signed into anything on this Supabase project".

alter table funeral.staff enable row level security;
alter table funeral.clients enable row level security;
alter table funeral.services enable row level security;
alter table funeral.pamphlets enable row level security;

-- Read-only from the app. Staff are added and removed in the SQL editor, so a compromised
-- session cannot write itself a colleague.
drop policy if exists "staff read the roster" on funeral.staff;
create policy "staff read the roster" on funeral.staff
  for select to authenticated using (funeral.is_staff());

drop policy if exists "staff full access" on funeral.clients;
create policy "staff full access" on funeral.clients
  for all to authenticated using (funeral.is_staff()) with check (funeral.is_staff());

drop policy if exists "staff full access" on funeral.services;
create policy "staff full access" on funeral.services
  for all to authenticated using (funeral.is_staff()) with check (funeral.is_staff());

drop policy if exists "staff full access" on funeral.pamphlets;
create policy "staff full access" on funeral.pamphlets
  for all to authenticated using (funeral.is_staff()) with check (funeral.is_staff());

-- ---------------------------------------------------------------------------
-- Storage: the deceased's photograph
-- ---------------------------------------------------------------------------
-- Named funeral-photos rather than service-photos because the bucket namespace is shared
-- with the other application on this project.
--
-- Public bucket. The photo's destination is a pamphlet handed to everyone at the service,
-- so signed URLs with an expiry would guard something about to be printed a hundred times
-- -- and a print run that breaks because a URL aged out is a worse failure than the one it
-- prevents. Paths are prefixed with the service uuid, so they are not guessable.

insert into storage.buckets (id, name, public)
values ('funeral-photos', 'funeral-photos', true)
on conflict (id) do nothing;

-- Public read comes from the bucket flag above; these govern writes, and only staff write.
drop policy if exists "staff upload funeral photos" on storage.objects;
create policy "staff upload funeral photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'funeral-photos' and funeral.is_staff());

drop policy if exists "staff replace funeral photos" on storage.objects;
create policy "staff replace funeral photos" on storage.objects
  for update to authenticated using (bucket_id = 'funeral-photos' and funeral.is_staff());

drop policy if exists "staff delete funeral photos" on storage.objects;
create policy "staff delete funeral photos" on storage.objects
  for delete to authenticated using (bucket_id = 'funeral-photos' and funeral.is_staff());

-- ---------------------------------------------------------------------------
-- Last step: put yourself on the staff list
-- ---------------------------------------------------------------------------
-- Create the account first under Authentication -> Users (tick "Auto Confirm User"), then
-- run this with that address. Until a row exists here, every query returns nothing and the
-- app shows the not-authorised screen -- which is the system working, not a bug.
--
--   insert into funeral.staff (user_id, name)
--   select id, 'Jerrell' from auth.users where email = 'you@example.com'
--   on conflict (user_id) do nothing;
