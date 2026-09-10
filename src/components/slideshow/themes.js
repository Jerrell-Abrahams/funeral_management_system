// The look of a slideshow, as data.
//
// A theme is a palette, a transition vocabulary and one optional procedural backdrop. It is
// deliberately not a template engine: no per-theme layout code, no bitmap assets, no extra
// typefaces. The two Garamonds in public/fonts are the whole type system -- self-hosted,
// latin-subset, and already the faces the printed pamphlet uses -- so themes differ on
// colour, scale and pacing instead. That constraint is what keeps a new theme a twelve-line
// object rather than a feature.
//
// ponytail: backdrops are drawn, not shipped. A radial gradient reads as soft light at any
// resolution, costs nothing to licence, and cannot pixelate on a chapel projector the way a
// stock cloud photograph would at 1920 wide.

// The full vocabulary. A theme names the subset it uses, and a theme that names one
// transition uses that one throughout -- which is exactly what "conservative" means here.
export const ALL_TRANSITIONS = ['crossfade', 'slide', 'wipe', 'dip'];

export const THEMES = {
  'elegant-black': {
    name: 'Elegant Black',
    description: 'Black ground, cream type, a gold rule. The default.',
    bg: '#0b0b0b',
    ink: '#f7f4ee',
    accent: '#b8975a',
    quiet: '#b4aea3',
    scrim: 'rgba(11, 11, 11, 0.45)',
    transitions: ALL_TRANSITIONS,
    backdrop: null,
  },

  traditional: {
    name: 'Traditional',
    description: 'Ivory and ink, sage rule, one gentle crossfade throughout.',
    // The printed pamphlet's own palette, so the video and the booklet in the family's
    // hands are recognisably the same thing.
    bg: '#f2efe7',
    ink: '#2b2a28',
    accent: '#6b7660',
    quiet: '#55524c',
    scrim: 'rgba(247, 244, 238, 0.55)',
    // Conservative means one transition, used every time. Nothing draws attention to itself.
    transitions: ['crossfade'],
    backdrop: null,
  },

  gospel: {
    name: 'Gospel',
    description: 'Deep warm ground and rich gold, with the closing verse given room.',
    bg: '#1a0f10',
    ink: '#f5ece0',
    accent: '#c9a227',
    quiet: '#b9a894',
    scrim: 'rgba(16, 9, 10, 0.5)',
    transitions: ['crossfade', 'dip'],
    backdrop: 'vignette',
  },

  celebration: {
    name: 'Celebration of Life',
    description: 'Warm light ground and terracotta, with all four transitions.',
    bg: '#f7f2e8',
    ink: '#3a352c',
    accent: '#c07a3e',
    quiet: '#6b6355',
    scrim: 'rgba(247, 242, 232, 0.55)',
    transitions: ALL_TRANSITIONS,
    backdrop: 'glow',
  },

  heavenly: {
    name: 'Heavenly',
    description: 'Pale light from above, cool blues, slow crossfades.',
    bg: '#eef2f6',
    ink: '#333b44',
    accent: '#9fb3c8',
    quiet: '#6b7684',
    scrim: 'rgba(238, 242, 246, 0.55)',
    transitions: ['crossfade', 'dip'],
    backdrop: 'glow',
  },
};

export const DEFAULT_THEME = 'elegant-black';

export const themeFor = (key) => THEMES[key] ?? THEMES[DEFAULT_THEME];

/**
 * `#rrggbb` at an alpha. Canvas gradients need rgba stops, and the palettes above are hex
 * because that is what every other colour in this repo is.
 */
export function withAlpha(hex, alpha) {
  const value = parseInt(String(hex).replace('#', ''), 16);
  if (!Number.isFinite(value)) return `rgba(0, 0, 0, ${alpha})`;
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}
