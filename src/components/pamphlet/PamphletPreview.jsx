import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2, RefreshCw } from 'lucide-react';
import { PamphletFlip } from './PamphletFlip';
import { PamphletFullscreen } from './PamphletFullscreen';
import { SHEET_W, SHEET_H } from './sheet';
import { cn } from '../ui/cn';

/**
 * Live preview. No spinner and no loading branch anywhere in here: this renders from local
 * state on every keystroke and must feel instant. A pamphlet that flickers while you type
 * is worse than one that lags.
 *
 * `rootRef` is handed down so PamphletEditor can measure the rendered panels for overflow.
 * Measuring the real preview rather than modelling the layout means the warning cannot
 * disagree with what is on screen.
 *
 * ponytail: renders ClassicBifold directly rather than through a template registry. There
 * is one template and the schema's check constraint allows one value; the registry goes in
 * the same commit as the second template, not before.
 */
export function PamphletPreview({ data, rootRef, className }) {
  const [flipped, setFlipped] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const frame = useRef(null);
  const [scale, setScale] = useState(0);

  const measure = useCallback(() => {
    const el = frame.current;
    if (el) setScale(Math.min(1, el.getBoundingClientRect().width / SHEET_W));
  }, []);

  // useLayoutEffect, not useEffect: this runs before paint, so the first frame is already
  // at the right scale. Measuring afterwards showed a full 1123px sheet for one frame in a
  // container with no height yet, which read as the layout jumping on every load.
  useLayoutEffect(measure, [measure]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <div className={cn('pamphlet-preview flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        {/* One sheet, so one control: turning it over rather than picking a side. Same
            button, same wording and the same flip as the full-size viewer -- two ways of
            saying the same thing was what the Outside/Inside pair was. */}
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? 'Turn over to the outside' : 'Turn over to the inside'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-2 px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-raised hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <RefreshCw size={14} /> Turn over
        </button>

        <button
          type="button"
          onClick={() => setFullscreen(true)}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-border-2 px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-raised hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <Maximize2 size={14} /> Full size
        </button>
      </div>

      <div ref={frame} className="w-full">
        {/* The transform does not affect layout, so the wrapper reserves the scaled height
            itself -- otherwise everything below the preview sits under it. */}
        <div
          className="pamphlet-frame pamphlet-flip-scene overflow-hidden rounded-lg border border-border shadow-[var(--shadow)]"
          style={{ height: scale ? SHEET_H * scale : undefined }}
        >
          {/* Withheld until measured rather than rendered at scale 1 and corrected: at this
              size the correction is a visible lurch, not a flicker. */}
          {scale > 0 && (
            <PamphletFlip data={data} flipped={flipped} scale={scale} frontRef={rootRef} />
          )}
        </div>
      </div>

      <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-dim">
        {flipped ? 'Inside' : 'Outside'} · A4 landscape · folded to A5 · showing at{' '}
        {Math.round(scale * 100)}%
      </p>

      <PamphletFullscreen data={data} open={fullscreen} onOpenChange={setFullscreen} />
    </div>
  );
}
