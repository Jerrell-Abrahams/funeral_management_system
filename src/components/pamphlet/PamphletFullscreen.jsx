import { useCallback, useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, RefreshCw } from 'lucide-react';
import { PamphletFlip } from './PamphletFlip';
import { SHEET_W, SHEET_H } from './sheet';

/**
 * The pamphlet at the size it will actually be, with the two sides of the sheet on a flip.
 *
 * Radix Dialog rather than the Fullscreen API: focus trap, Escape, scroll lock and the
 * exit animation all come with it, it is already a dependency, and the browser's own
 * fullscreen would put a permission-shaped prompt between the operator and their work.
 *
 * The sheet itself is PamphletFlip, shared with the inline preview.
 */
export function PamphletFullscreen({ data, open, onOpenChange }) {
  const [flipped, setFlipped] = useState(false);
  // A callback ref, not useRef: Radix's Portal renders nothing on the commit where `open`
  // flips true and only portals its content in on the next one. A layout effect keyed on
  // `open` therefore measured a node that did not exist yet, left scale at 0, and the
  // dialog opened as two buttons over an empty screen -- until any window resize measured
  // it again. Keying on the node itself cannot run before the node.
  const [frame, setFrame] = useState(null);
  const [scale, setScale] = useState(0);

  // Unlike the inline preview, this fits both axes -- there is a viewport height to respect
  // here, and a sheet scaled to width alone would run off the bottom of the screen.
  //
  // ResizeObserver rather than a window resize listener, as in the inline preview: it
  // delivers the first measurement itself, so there is no separate first-measure path to
  // get wrong, and it also catches the browser chrome appearing or the page zooming.
  const measure = useCallback(() => {
    if (!frame) return;
    const { width, height } = frame.getBoundingClientRect();
    setScale(Math.min(width / SHEET_W, height / SHEET_H, 1));
  }, [frame]);

  useEffect(() => {
    if (!frame) return;
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frame, measure]);

  // Reset to the cover each time it opens. Reopening onto the back of the sheet is
  // disorienting when the button that opened it said "preview".
  useEffect(() => {
    if (open) setFlipped(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="pamphlet-fullscreen fixed inset-0 z-50 flex flex-col focus:outline-none data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out"
        >
          <Dialog.Title className="sr-only">
            Pamphlet preview for {data.deceasedName || 'this service'}
          </Dialog.Title>

          <div className="flex flex-none items-center justify-between gap-3 px-4 py-3">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-dim">
              {flipped ? 'Inside — order of service and life story' : 'Outside — back panel and cover'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-2 px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-raised hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <RefreshCw size={14} /> Turn over
              </button>
              <Dialog.Close asChild>
                <button
                  aria-label="Close preview"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-border-2 text-muted transition-colors hover:bg-raised hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <X size={16} />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* Clicking the sheet turns it over. The button above is the labelled equivalent,
              and the arrow keys and space bar do the same. */}
          <div
            ref={setFrame}
            onClick={() => setFlipped((f) => !f)}
            className="pamphlet-flip-scene flex min-h-0 flex-1 cursor-pointer items-center justify-center p-4 pt-0"
          >
            {scale > 0 && <PamphletFlip data={data} flipped={flipped} scale={scale} />}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
