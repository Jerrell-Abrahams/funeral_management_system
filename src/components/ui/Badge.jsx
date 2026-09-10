import { cn } from './cn';

// Only services carry a status. The colour answers "does this need me today?" rather than
// grading the service itself -- which is why completed is the quiet one and planning is
// the loud one, the opposite of the usual green-means-finished reflex.
const TONE = {
  planning: 'warn', // details still missing
  scheduled: 'ok', // date, time and venue settled
  completed: 'neutral', // it has taken place; nothing left to do
};

// Written out rather than built as `bg-${tone}`: Tailwind scans source text for complete
// class names, and an interpolated one is never generated.
const TONE_CLASS = {
  ok: { dot: 'bg-ok', text: 'text-ok' },
  warn: { dot: 'bg-warn', text: 'text-warn' },
  neutral: { dot: 'bg-neutral', text: 'text-neutral' },
};

// 7px dot plus the lowercase status. align-middle because an inline-flex takes its
// baseline from its first flex item -- here a 7px dot -- so it otherwise sits low.
export function StatusBadge({ status, className }) {
  const tone = TONE_CLASS[TONE[status]] || TONE_CLASS.neutral;
  return (
    <span className={cn('inline-flex items-center gap-1.5 align-middle text-[12.5px]', tone.text, className)}>
      <span className={cn('h-[7px] w-[7px] flex-none rounded-full', tone.dot)} />
      {status}
    </span>
  );
}

export const STATUSES = Object.keys(TONE);
