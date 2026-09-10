import { Button } from './Button';
import { cn } from './cn';

// The reference console had no shared empty state -- each screen wrote its own "no results
// yet" string inline, and they drifted. One component so every list reads the same way,
// and so writing real copy is the path of least resistance rather than an extra step.
//
// `description` is not optional by accident: a title alone ("No services yet") tells the
// staff member what is missing but not what to do about it, which is the entire job of
// this component.
export function EmptyState({ icon: Icon, title, description, action, onAction, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-panel px-6 py-14 text-center',
        className
      )}
    >
      {Icon && (
        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-raised text-dim">
          <Icon size={19} />
        </span>
      )}
      <div className="space-y-1">
        <h3 className="text-[13.5px] font-semibold text-text">{title}</h3>
        <p className="mx-auto max-w-[42ch] text-[13px] leading-relaxed text-muted">{description}</p>
      </div>
      {action && (
        <Button variant="secondary" onClick={onAction} className="mt-1">
          {action}
        </Button>
      )}
    </div>
  );
}
