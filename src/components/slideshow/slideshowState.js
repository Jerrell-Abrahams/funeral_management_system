// Reading and writing services.slideshow_state.
//
// The column stores the *arrangement*, never the files -- see 003_slideshow_state.sql. So
// restoring a sitting is a two-step thing that only completes when the operator re-picks
// the folder: the theme and the settings come back on load, and the running order snaps back
// the moment the photographs are there to apply it to.
//
// Pure on purpose. Everything here decides something that would otherwise be buried in a
// component, and getting `applySavedOrder` subtly wrong would silently reshuffle a family's
// photographs -- which nobody would notice until the service.

import { DEFAULT_THEME, THEMES } from './themes.js';
import { DEFAULT_RESOLUTION, RESOLUTIONS } from './timeline.js';

export const DEFAULT_TITLE_LINE = 'In loving memory of';

/** The column's contents turned into the page's settings, with every field defended. */
export function readState(raw) {
  const state = raw && typeof raw === 'object' ? raw : {};
  return {
    themeKey: THEMES[state.theme] ? state.theme : DEFAULT_THEME,
    // An empty string is a real choice -- some families want no line above the name at all --
    // so only a missing or non-string value falls back to the default.
    titleLine: typeof state.title_line === 'string' ? state.title_line : DEFAULT_TITLE_LINE,
    resolution: RESOLUTIONS[state.resolution] ? state.resolution : DEFAULT_RESOLUTION,
    songStart: Number.isFinite(state.song_start) && state.song_start > 0 ? state.song_start : 0,
    order: Array.isArray(state.photos) ? state.photos.filter((n) => typeof n === 'string') : [],
    // Kept as its own map rather than folded into `photos`, so a row saved before rotation
    // existed still reads, and so the order logic never has to care about it.
    rotations: readRotations(state.rotations),
  };
}

/** Filename -> quarter turns clockwise, 1-3. Anything else is dropped rather than trusted. */
function readRotations(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const clean = {};
  for (const [name, value] of Object.entries(raw)) {
    const quarters = Math.round(value);
    if (Number.isFinite(quarters) && quarters > 0 && quarters < 4) clean[name] = quarters;
  }
  return clean;
}

/** The page's settings turned back into the column's contents. */
export function writeState({ themeKey, titleLine, resolution, songStart, order, rotations }) {
  return {
    theme: themeKey,
    title_line: titleLine,
    resolution,
    song_start: Math.round(songStart) || 0,
    photos: order,
    rotations: rotations ?? {},
  };
}

/** The rotations of the photographs currently in the list, by filename. Upright ones omitted. */
export function collectRotations(photos) {
  const map = {};
  for (const photo of photos) {
    if (photo.rotation) map[photo.file.name] = photo.rotation;
  }
  return map;
}

/**
 * Puts saved rotations back on freshly-picked photographs.
 *
 * Matched by filename like the order is, and for the same reason: it is the only handle that
 * survives the files themselves not being stored. A photograph that was turned upright last
 * week comes back upright rather than sideways again.
 */
export function applySavedRotations(photos, rotations) {
  if (!rotations || !Object.keys(rotations).length) return photos;
  return photos.map((photo) =>
    rotations[photo.file.name] ? { ...photo, rotation: rotations[photo.file.name] } : photo
  );
}

/**
 * Puts a freshly-picked set of photographs back into the order someone arranged last week.
 *
 * Matching is by filename, which is the only handle that survives the files themselves not
 * being stored. Two rules make it safe when the folder has changed since:
 *
 *   - a photograph the saved order does not mention keeps its position relative to the other
 *     newcomers and lands after everything that was arranged, rather than being dropped or
 *     scattered into the middle;
 *   - a name in the saved order that is no longer in the folder is simply skipped.
 *
 * Stable within each group, so the filename sort the caller already did still decides the
 * order of anything new.
 */
export function applySavedOrder(photos, order) {
  if (!order?.length) return photos;

  const rank = new Map();
  order.forEach((name, i) => {
    // First occurrence wins, so a duplicated name in a stale saved order cannot pull a
    // photograph to a later position than the operator put it.
    if (!rank.has(name)) rank.set(name, i);
  });

  const known = [];
  const unknown = [];
  for (const photo of photos) {
    (rank.has(photo.file.name) ? known : unknown).push(photo);
  }

  known.sort((a, b) => rank.get(a.file.name) - rank.get(b.file.name));
  return [...known, ...unknown];
}
