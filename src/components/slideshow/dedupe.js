// Families send the same photograph twice -- two WhatsApp batches a day apart, or one
// picture forwarded by three relatives. It reaches the operator as two files, and without
// this the same face appears twice in the show ten seconds apart.
//
// Exact matches only: byte-identical files. That covers the forwarded-twice case, which is
// the common one. It does NOT catch the same photograph at two resolutions or re-compressed
// by a messaging app -- that needs perceptual hashing, which is a real build and belongs
// behind evidence that it happens.

// Hashing a file means reading every byte of it, so results are remembered per File object.
// A WeakMap because the entry should die with the file when the operator removes the row.
const digests = new WeakMap();

async function sha256(file) {
  const cached = digests.get(file);
  if (cached) return cached;

  const buffer = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const hex = [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
  digests.set(file, hex);
  return hex;
}

/**
 * The incoming files that are not already in `existing`, and not repeats of each other.
 *
 * The size check ahead of the hash is not an optimisation to be clever about -- it is exact.
 * Two byte-identical files necessarily have the same length, so any size appearing only once
 * across the whole set cannot be a duplicate and never needs opening. In the ordinary case,
 * where forty photographs are forty different sizes, this reads nothing at all.
 *
 * Order is preserved, and the first copy of a duplicate is the one kept.
 */
export async function dedupeFiles(existing, incoming, hash = sha256) {
  const sizes = new Map();
  for (const file of [...existing, ...incoming]) {
    sizes.set(file.size, (sizes.get(file.size) ?? 0) + 1);
  }
  const collides = (file) => sizes.get(file.size) > 1;

  const seen = new Set();
  for (const file of existing) {
    if (collides(file)) seen.add(await hash(file));
  }

  const kept = [];
  for (const file of incoming) {
    if (!collides(file)) {
      kept.push(file);
      continue;
    }
    const digest = await hash(file);
    if (seen.has(digest)) continue;
    seen.add(digest);
    kept.push(file);
  }

  return kept;
}

/**
 * crypto.subtle only exists in a secure context. Localhost and https both qualify, so this
 * is really only false if someone serves the app over plain http on a LAN address -- in
 * which case duplicates get through rather than the whole add failing.
 */
export const canDedupe = () => typeof crypto !== 'undefined' && !!crypto.subtle;
