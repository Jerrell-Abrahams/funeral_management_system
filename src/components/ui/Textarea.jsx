import { cn } from './cn';

// Same border, background, focus ring and 13.5px type as Input -- a form mixing the two
// should not show a seam. Height is a class at the call site: the obituary wants eight
// rows and a phone note wants three, which is not worth a size prop.
export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        'w-full rounded-md border border-border-2 bg-panel px-[11px] py-2 text-[13.5px] leading-relaxed text-text',
        'placeholder:text-dim focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}
