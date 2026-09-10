import { useEffect, useRef, useState } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Button } from './Button';
import { Input } from './Input';

// `confirmWord` opts a dialog into typed confirmation -- the user has to type the word
// before the button unlocks. Reserved for deletes that take other records with them: a
// service cascades to its pamphlets, and there is no undo anywhere in this app.
//
// The word is deliberately a plain "delete" rather than the deceased's name. The
// type-the-name pattern is the stronger guard, but asking a funeral director to type a
// dead person's name to erase their file is not a thing this product should do.
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive,
  onConfirm,
  confirmWord,
}) {
  // Same reason as Modal: callers null the record being confirmed on close, which would
  // blank the title and description for the length of the exit animation.
  const last = useRef({ title: null, description: null });
  if (open) last.current = { title, description };

  const shown = open ? { title, description } : last.current;

  const [typed, setTyped] = useState('');
  // Clear on open, not on close -- clearing on close empties the box while the exit
  // animation is still running.
  useEffect(() => {
    if (open) setTyped('');
  }, [open]);

  const locked = confirmWord ? typed.trim().toLowerCase() !== confirmWord.toLowerCase() : false;

  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        {/* Same z-40/z-50 as Modal: without it the sticky topbar (z-5) sits over the dim,
            and a delete confirmation with a live "New service" button showing through it
            reads as a dialog you can click past. */}
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/60 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-panel p-5 shadow-[var(--shadow)] focus:outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out">
          <AlertDialog.Title className="text-[15px] font-semibold text-text">{shown.title}</AlertDialog.Title>
          {shown.description && (
            <AlertDialog.Description className="mt-2 text-[13px] leading-relaxed text-muted">
              {shown.description}
            </AlertDialog.Description>
          )}

          {confirmWord && (
            <label className="mt-4 flex flex-col gap-1.5 text-xs font-medium text-text/70">
              Type <span className="font-mono text-text">{confirmWord}</span> to confirm
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </label>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </AlertDialog.Cancel>
            {/* Not wrapped in AlertDialog.Action while locked: Action closes the dialog on
                click regardless of the disabled attribute Radix passes through. */}
            {locked ? (
              <Button variant={destructive ? 'destructive' : 'primary'} disabled>
                {confirmLabel}
              </Button>
            ) : (
              <AlertDialog.Action asChild>
                <Button variant={destructive ? 'destructive' : 'primary'} onClick={onConfirm}>
                  {confirmLabel}
                </Button>
              </AlertDialog.Action>
            )}
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
