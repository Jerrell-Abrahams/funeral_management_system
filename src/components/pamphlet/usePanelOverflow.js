import { useEffect, useState } from 'react';

// Panels are a fixed 148.5 x 210mm and `overflow: hidden`, so text that outgrows one is
// silently cut at print. This is the most likely real failure in the whole app -- an
// obituary is written in a textarea with no sense of the page it lands on -- and the only
// moment to catch it is before the paper goes in.
//
// Reads scrollHeight against clientHeight, which is truthful precisely because the panel
// clips. Returns px over, per named panel; the caller phrases it.
//
// ponytail: measures the live preview rather than modelling the layout. A model would be a
// second implementation of the stylesheet, and it would drift the first time anyone changed
// a margin.

const PANEL_NAMES = ['back', 'cover', 'order', 'obituary'];

// The panels whose type the text scale actually multiplies -- see --pamphlet-text in
// pamphlet.css. The cover is absent on purpose: its name and dates are fixed sizes, because
// shrinking the name of the deceased to win three lines of obituary is the wrong trade. So
// shrinking to fit can never rescue a clipped cover, and must not be offered as though it
// could.
export const SCALED_PANELS = ['back', 'order', 'obituary'];

export function usePanelOverflow(rootRef, deps = []) {
  const [overflow, setOverflow] = useState({});

  useEffect(() => {
    let cancelled = false;

    const measure = () => {
      const root = rootRef.current;
      if (!root || cancelled) return;
      const next = {};
      for (const name of PANEL_NAMES) {
        const panel = root.querySelector(`[data-panel="${name}"]`);
        if (!panel) continue;
        // A pixel of slack: sub-pixel layout rounding otherwise reports a permanent
        // one-pixel overflow on panels that fit perfectly well.
        const over = panel.scrollHeight - panel.clientHeight;
        if (over > 1) next[name] = over;
      }
      setOverflow((prev) => {
        const same =
          Object.keys(prev).length === Object.keys(next).length &&
          Object.keys(next).every((k) => prev[k] === next[k]);
        return same ? prev : next;
      });
    };

    measure();

    // Serif metrics differ enough from the fallback that a measurement taken before the
    // webfonts land can be out by several lines -- in both directions.
    document.fonts?.ready.then(measure).catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return overflow;
}

// Turns px of overflow into something a person can act on. The line height is the
// obituary's -- 12.5px at 1.75 -- scaled by the pamphlet's text scale, which is the panel
// this almost always fires on.
export function overflowLines(px, textScale = 1) {
  return Math.max(1, Math.ceil(px / (12.5 * 1.75 * textScale)));
}
