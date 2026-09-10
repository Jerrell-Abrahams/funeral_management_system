# funeral_management_system

Internal admin for a funeral parlour. Records the arrangements for a service and prints
the memorial pamphlet the family hands out.

Vite + React + Tailwind v4 + Supabase. No backend — the browser talks to Supabase
directly, and RLS is what stands between the publishable key and the data.

## Setup

**1. Database.** Supabase → SQL Editor, paste [`src/db/schema.sql`](src/db/schema.sql) and
run it. Everything is created in a `funeral` schema rather than `public`, because this
project is shared with another application that owns tables there. The file is re-runnable.

Then run the numbered files beside it, in order — [`002_builder_additions.sql`](src/db/002_builder_additions.sql)
and [`003_slideshow_state.sql`](src/db/003_slideshow_state.sql). They are separate files
because `schema.sql` creates its tables with `if not exists`, so a second run of it would
never add a new column. Each is re-runnable and safe against a database that already has it.

**2. Expose the schema.** Project Settings → API → **Exposed schemas** → add `funeral`.
PostgREST only serves schemas on that list; without this every query returns 404.

**3. Environment.** Copy `.env.example` to `.env`:

```
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

The **publishable** key (older projects call it `anon`) belongs in the browser bundle and
is safe there. The **secret** key — `sb_secret_...`, formerly `service_role` — bypasses RLS
entirely and must never appear in this repo.

**4. Accounts.** There is no self-registration. Create each staff account by hand under
Authentication → Users, ticking "Auto Confirm User", and turn signup off under
Authentication → Providers → Email. Password resets happen in the same place.

**5. Staff list.** A shared project means a shared `auth.users`, so a valid session only
proves someone signed into *something* on this project. Membership of `funeral.staff` is
what grants access to the parlour's data, and RLS enforces it on every table:

```sql
insert into funeral.staff (user_id, name)
select id, 'Your name' from auth.users where email = 'you@example.com'
on conflict (user_id) do nothing;
```

Until that row exists the app shows "not on the staff list". That is the system working,
not a bug.

**6. Run.**

```
npm install
npm run dev
```

**7. Sample data (optional).** [`src/db/seed.sql`](src/db/seed.sql) inserts two clients and
two services — one complete and ready to print, one barely started so the unset-field and
empty states are visible — plus a pamphlet with one field diverged from its service. Safe
to re-run; the file ends with the DELETE that removes it again.

## Scripts

| | |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run lint` | oxlint |
| `npm test` | `node --test` — unit tests live beside what they test, as `*.test.js` |

## Notes

**Printing.** Pamphlets print from the browser (Ctrl/⌘-P → Save as PDF). The template
carries its own `@page { size: A4 landscape; margin: 0 }`, so print at 100% scale with
"Background graphics" on and margins set to None, then duplex on the short edge and fold.

**Themes.** Dark is the default, light is opt-in from Settings and stored per device. The
pamphlet does not participate — its paper is warm off-white in both, because a print
artifact has no dark mode.

**Photos** go to the `funeral-photos` storage bucket, named for the shared project rather
than the app. Public bucket, paths prefixed by service uuid.

**Supabase free tier** pauses a project after about a week of inactivity. A quiet fortnight
means unpausing from the dashboard before the app will load.
