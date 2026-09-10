// Dates only -- there is no money anywhere in this app.

// Postgres `date` columns arrive as 'YYYY-MM-DD'. `new Date('2025-01-25')` parses that as
// UTC midnight, so every timezone behind UTC renders the day before: a service on the 25th
// printing as the 24th on a hundred pamphlets. Building the date from its parts keeps it
// local and literal, which is what a calendar date is.
const parseDate = (d) => {
  if (!d) return null;
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(day)) return null;
  const parsed = new Date(y, m - 1, day);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Admin tables. The em dash is deliberate -- a blank cell reads as a rendering fault.
export const day = (d) => {
  const parsed = parseDate(d);
  return parsed ? parsed.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
};

// The long form the pamphlet prints: "Saturday, 25 January 2025". Returns '' rather than a
// dash, because an unset date on a pamphlet must print as nothing at all.
export const longDay = (d) => {
  const parsed = parseDate(d);
  return parsed
    ? parsed.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : '';
};

// The cover's birth and death dates: "4 March 1938". No weekday -- nobody needs to know
// which day of the week someone was born, and on a 62mm centred cover it wraps.
export const mediumDay = (d) => {
  const parsed = parseDate(d);
  return parsed ? parsed.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
};

// 'sv' is the ISO-shaped locale, so this is the LOCAL calendar date -- toISOString() would
// be UTC and hand back yesterday until 02:00 SAST.
export const today = () => new Date().toLocaleDateString('sv');
