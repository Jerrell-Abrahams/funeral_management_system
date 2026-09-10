import { createClient } from '@supabase/supabase-js';

// Every table lives in the `funeral` schema, not `public` -- this Supabase project is
// shared with another application that owns tables there. Setting it once here means
// `.from('services')` resolves to funeral.services everywhere, with no prefixes to forget.
//
// The schema must also be listed under Project Settings -> API -> Exposed schemas, or
// PostgREST will not serve it and every query 404s.
//
// The publishable key ships in the browser bundle, which is fine and intended: RLS gates
// every table on funeral.is_staff(), so on its own it opens nothing. The secret key must
// never appear here -- it bypasses RLS entirely.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { db: { schema: 'funeral' } }
);

export const PHOTO_BUCKET = 'funeral-photos';
