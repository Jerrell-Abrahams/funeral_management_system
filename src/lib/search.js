// Filtering happens in the browser against rows that are already loaded, not as an ilike
// round trip. The lists fetch everything -- there is no pagination, because a parlour doing
// tens of services a month takes years to reach a page's worth -- so the rows are sitting
// in memory already and a server filter would be a network call to search data the browser
// is holding.
//
// ponytail: ceiling is the unpaginated fetch, not this function. When one list stops
// fitting in a single request, pagination and a server-side filter arrive together.
export const matches = (query, ...fields) => {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
};
