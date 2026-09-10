// The database stores the full public URL of a photo, because that is what the template
// needs and it keeps the pamphlet renderer free of any Supabase dependency. Deleting one
// needs the object path back out of that URL.
//
// A public object URL looks like:
//   https://<ref>.supabase.co/storage/v1/object/public/funeral-photos/<service-id>/<file>
// and the part after the bucket name is the path the storage API wants.

export const objectPathFromUrl = (url, bucket) => {
  if (typeof url !== 'string' || !url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const at = url.indexOf(marker);
  if (at === -1) return null;
  // Strip any ?token= or #fragment a signed or cache-busted URL might carry.
  const path = url.slice(at + marker.length).split(/[?#]/)[0];
  return path ? decodeURIComponent(path) : null;
};
