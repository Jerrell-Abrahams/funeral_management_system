import { RotateCcw, AlertTriangle, Minimize2 } from 'lucide-react';
import { Field, Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Card, CardTitle } from '../ui/Card';
import { Select, SelectItem } from '../ui/Select';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { CLOSING_VERSES } from './presets';
import { TEXT_SCALES, nextTextScale } from './textScale';
import { overflowLines, SCALED_PANELS } from './usePanelOverflow';

// [column, label, type, rows]
const GROUPS = [
  [
    'The deceased',
    [
      ['deceased_name', 'Full name', 'text'],
      ['date_of_birth', 'Date of birth', 'date'],
      ['date_of_death', 'Date of death', 'date'],
    ],
  ],
  [
    'The service',
    [
      ['service_date', 'Date', 'date'],
      ['service_time', 'Time', 'text'],
      ['service_venue', 'Venue', 'text'],
      ['officiant_name', 'Officiant', 'text'],
    ],
  ],
  [
    'Words',
    [
      ['obituary_text', 'Obituary', 'textarea', 8],
      ['family_message', 'Message from the family', 'textarea', 3],
      ['closing_verse', 'Closing verse', 'textarea', 3],
      ['closing_verse_attribution', 'Verse attribution', 'text'],
      ['family_signature', 'Family signature', 'text'],
    ],
  ],
];

// Which printed panel a field lands on, so an overflow warning appears under the text that
// caused it rather than somewhere generic.
//
// The name is on here too. It is the one field on the cover long enough to outgrow it --
// four given names and a double-barrelled surname -- and the cover is the panel where a
// silent clip is least forgivable.
const PANEL_OF = {
  deceased_name: 'cover',
  obituary_text: 'obituary',
  family_message: 'back',
  closing_verse: 'back',
};

/**
 * Edits the pamphlet, never the service.
 *
 * Each field shows the service's value until you change it; from then on this pamphlet
 * keeps its own copy and the service can move underneath without disturbing it. That is
 * the whole point of the design -- a shortened obituary that fits the panel should not
 * rewrite the record of the person's life.
 *
 * Typing a value back to exactly what the service says deletes the override rather than
 * storing an identical copy, so a field can always find its way home. Without that,
 * "follows the service" is a state you can leave but never re-enter.
 */
export function PamphletForm({
  service,
  overrides,
  onChange,
  textScale = 1,
  onTextScaleChange,
  onShrinkToFit,
  overflow = {},
}) {
  // What a field currently shows: this pamphlet's version if it has one, the service's
  // otherwise. The cross-field date checks below have to read the same values the operator
  // is looking at, not the service's, or an override would be checked against a date it
  // replaced.
  const valueOf = (key) => (key in overrides ? (overrides[key] ?? '') : (service?.[key] ?? ''));

  // The two orderings that are always wrong, checked because this is a print artifact: a
  // date typed into the neighbouring box is not caught by anything else, and the family
  // finds it on paper. ISO date strings -- what <input type="date"> holds and what a
  // Postgres `date` comes back as -- compare correctly as text.
  const dateWarning = (key) => {
    const [dob, dod, svc] = ['date_of_birth', 'date_of_death', 'service_date'].map(valueOf);
    if (key === 'date_of_death' && dob && dod && dob > dod)
      return 'This is before the date of birth. Check which box each date belongs in.';
    if (key === 'service_date' && dod && svc && svc < dod)
      return 'This is before the date of death. Check which box each date belongs in.';
    return null;
  };

  // Offered only when it would do something: a panel the scale can reach is actually
  // clipped, and there is a smaller step to go to. A button that no-ops is worse than no
  // button on the screen where the operator is deciding whether this is safe to print.
  const canShrink =
    onShrinkToFit && nextTextScale(textScale) !== undefined && SCALED_PANELS.some((p) => overflow[p]);

  const set = (key, value) => {
    const base = service?.[key] ?? '';
    const next = { ...overrides };
    if (value === base) delete next[key];
    else next[key] = value;
    onChange(next);
  };

  const reset = (key) => {
    const next = { ...overrides };
    delete next[key];
    onChange(next);
  };

  // Fills the verse and its attribution together. Getting an attribution wrong is the kind
  // of mistake that reaches a hundred printed copies, so the two move as one.
  const chooseVerse = (id) => {
    const verse = CLOSING_VERSES.find((v) => v.id === id);
    if (!verse) return;
    const next = { ...overrides };
    for (const [key, value] of [
      ['closing_verse', verse.text],
      ['closing_verse_attribution', verse.attribution],
    ]) {
      if (value === (service?.[key] ?? '')) delete next[key];
      else next[key] = value;
    }
    onChange(next);
  };

  return (
    <>
      {GROUPS.map(([heading, fields]) => (
        <Card key={heading} className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{heading}</CardTitle>
            {heading === 'Words' && (
              <div className="flex items-center gap-2">
                {canShrink && (
                  <Button variant="secondary" onClick={onShrinkToFit}>
                    <Minimize2 size={14} /> Shrink to fit
                  </Button>
                )}
                <label className="flex items-center gap-2 text-[11px] text-dim">
                  Text size
                  <Select
                    value={String(textScale)}
                    onValueChange={(v) => onTextScaleChange?.(Number(v))}
                    className="h-8 w-[92px]"
                  >
                    {TEXT_SCALES.map((value) => (
                      <SelectItem key={value} value={String(value)}>
                        {Math.round(value * 100)}%
                      </SelectItem>
                    ))}
                  </Select>
                </label>
              </div>
            )}
          </div>

          {fields.map(([key, label, type, rows]) => {
            const overridden = key in overrides;
            const value = valueOf(key);
            const common = { value, onChange: (e) => set(key, e.target.value) };
            const over = overflow[PANEL_OF[key]];
            const badDate = dateWarning(key);

            return (
              <div key={key} className="space-y-1.5">
                {key === 'closing_verse' && (
                  <Select value="" onValueChange={chooseVerse} placeholder="Choose a familiar verse…">
                    {CLOSING_VERSES.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </Select>
                )}

                <Field
                  label={label}
                  hint={
                    overridden ? (
                      <span className="inline-flex items-center gap-1.5">
                        Edited for this pamphlet.
                        <button
                          type="button"
                          onClick={() => reset(key)}
                          className="inline-flex items-center gap-1 text-accent hover:underline"
                        >
                          <RotateCcw size={11} /> Use the service&rsquo;s version
                        </button>
                      </span>
                    ) : undefined
                  }
                >
                  {type === 'textarea' ? <Textarea rows={rows} {...common} /> : <Input type={type} {...common} />}
                </Field>

                {over && <OverflowWarning px={over} textScale={textScale} field={key} />}
                {badDate && <Warning>{badDate}</Warning>}
              </div>
            );
          })}
        </Card>
      ))}
    </>
  );
}

// Not a toast. This is a state of the document, not an event -- it is true until the text
// or the date changes, and something that fades after four seconds cannot say that.
//
// role="status": it appears and disappears without focus ever moving to it, so without this
// a screen-reader user is the one person who never hears that the obituary will be cut.
export function Warning({ children, className }) {
  return (
    <p
      role="status"
      className={cn(
        'flex items-start gap-2 rounded-md border border-warn/35 bg-warn/8 px-2.5 py-2 text-[12px] leading-relaxed text-warn',
        className
      )}
    >
      <AlertTriangle size={14} className="mt-px flex-none" />
      <span>{children}</span>
    </p>
  );
}

export function OverflowWarning({ px, textScale = 1, field, className }) {
  // The cover is its own case. Its type is deliberately not scaled, so neither the line
  // arithmetic below nor any advice about text size applies -- and the cover is centred,
  // which means half the overflow goes off the top where scrollHeight cannot see it. All
  // that is honestly knowable here is that it does not fit.
  if (PANEL_OF[field] === 'cover')
    return (
      <Warning className={className}>
        This name is too long for the cover and is cut off when it prints. Shorten it &mdash;
        initials for the middle names, or the name the family used.
      </Warning>
    );

  const lines = overflowLines(px, textScale);
  const isObituary = field === 'obituary_text';

  return (
    <Warning className={className}>
      {isObituary ? 'This obituary runs' : 'This panel runs'} about {lines}{' '}
      {lines === 1 ? 'line' : 'lines'} past the panel, and the overflow is cut off when it
      prints. Shorten the text, or use Shrink to fit.
    </Warning>
  );
}
