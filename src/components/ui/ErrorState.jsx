import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';
import { cn } from './cn';

// The failed-fetch branch. Deliberately the same shape as EmptyState: from the reader's
// side "there is nothing here" and "we could not load it" are the same moment, and two
// different layouts for it would be noise.
//
// A retry that does nothing is worse than no button, so onRetry is what gates it -- pass
// the same loader the page calls on mount.
//
// `description` should say what to do next in the interface's voice, not restate a status
// code. "Check your connection and try again", never "Error: 500".
export function ErrorState({ title = "Couldn't load this", description, onRetry, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-panel px-6 py-14 text-center',
        className
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-bad/35 bg-bad/8 text-bad">
        <AlertTriangle size={19} />
      </span>
      <div className="space-y-1">
        <h3 className="text-[13.5px] font-semibold text-text">{title}</h3>
        <p className="mx-auto max-w-[42ch] text-[13px] leading-relaxed text-muted">
          {description || 'Check your connection and try again.'}
        </p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry} className="mt-1">
          Try again
        </Button>
      )}
    </div>
  );
}
