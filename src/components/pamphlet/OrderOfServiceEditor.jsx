import { useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { X, Plus, GripVertical, ListPlus } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { STANDARD_ORDER } from './presets';

/**
 * The running order for the service. Edited here rather than on the service page because
 * whoever is arranging the order is the person laying out the pamphlet, and sending them to
 * another screen to add a hymn is the friction that gets an app worked around.
 *
 * It writes to services.order_of_service, not to the pamphlet's overrides: the running
 * order is what actually happens at the funeral, not a presentation tweak for one print.
 *
 * Reorder.Group comes from `motion`, already a dependency for every animation in the app --
 * no drag library was added. motion's Reorder has no keyboard dragging of its own and §8
 * requires a keyboard path regardless, so the grip handle carries it: focusable, and
 * ArrowUp/ArrowDown move the row. That is the slideshow's PhotoList pattern, for the same
 * reason -- two extra buttons on every row is real clutter next to three text fields, and
 * dragging is how anyone with a mouse actually reorders. `MotionConfig reducedMotion="user"`
 * in App.jsx covers prefers-reduced-motion.
 *
 * Items carry a `_k` key that exists only in the browser, so a row keeps its identity --
 * and its focus, and its drag position -- through a reorder. PamphletEditor strips it
 * before saving.
 */
export function OrderOfServiceEditor({ items, onChange }) {
  const add = () =>
    onChange([...items, { _k: crypto.randomUUID(), time: '', title: '', performer: '' }]);

  const useStandard = () =>
    onChange(STANDARD_ORDER.map((item) => ({ ...item, _k: crypto.randomUUID() })));

  if (items.length === 0) {
    return (
      <div className="space-y-3 rounded-md border border-dashed border-border-2 px-3 py-6 text-center">
        <p className="text-[13px] text-muted">
          Nothing in the order of service yet. Start from the usual running order, or add
          items one at a time.
        </p>
        <div className="flex justify-center gap-2">
          <Button type="button" onClick={useStandard}>
            <ListPlus size={15} /> Use a standard order
          </Button>
          <Button type="button" variant="secondary" onClick={add}>
            <Plus size={15} /> Add item
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* axis="y" keeps a dragged row in its column; without it a sideways nudge drifts the
          row out over the form. */}
      <Reorder.Group axis="y" values={items} onReorder={onChange} className="space-y-2">
        {items.map((item, i) => (
          <OrderRow
            key={item._k}
            item={item}
            index={i}
            count={items.length}
            onChange={(patch) => onChange(items.map((it, n) => (n === i ? { ...it, ...patch } : it)))}
            onMove={(delta) => {
              const to = i + delta;
              if (to < 0 || to >= items.length) return;
              const next = [...items];
              [next[i], next[to]] = [next[to], next[i]];
              onChange(next);
            }}
            onRemove={() => onChange(items.filter((_, n) => n !== i))}
          />
        ))}
      </Reorder.Group>

      <Button type="button" variant="secondary" onClick={add}>
        <Plus size={15} /> Add item
      </Button>
    </div>
  );
}

function OrderRow({ item, index, count, onChange, onMove, onRemove }) {
  // Drag starts from the handle only. Without this the whole row is a drag surface and
  // selecting text inside the title field starts dragging the row instead.
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      // Lifts the row being dragged above its neighbours rather than letting them overlap it.
      whileDrag={{ scale: 1.01, zIndex: 1, position: 'relative' }}
      // The lift shadow is a class, not a whileDrag value. Anything whileDrag writes is an
      // inline style, and motion clears those by ceasing to write them -- it never unsets
      // them -- so the shadow stayed burnt onto every row that had ever been dragged.
      // A class React owns comes off cleanly.
      onDragStart={() => setDragging(true)}
      onDragEnd={() => setDragging(false)}
      className={`flex items-start gap-2 rounded-md bg-panel${dragging ? ' shadow-[var(--shadow)]' : ''}`}
    >
      <button
        type="button"
        aria-label={`Move item ${index + 1} of ${count} — drag, or use the up and down arrow keys`}
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          // Or the arrow keys scroll the page out from under the row being moved.
          e.preventDefault();
          const handle = e.currentTarget;
          onMove(e.key === 'ArrowUp' ? -1 : 1);
          // Focus stays on this button while the element itself moves, so nothing brings it
          // back into view on its own -- and a row walked past the fold would leave the
          // operator holding a key with nothing visibly happening.
          requestAnimationFrame(() => handle.scrollIntoView({ block: 'nearest' }));
        }}
        className="flex h-[34px] w-5 flex-none cursor-grab touch-none items-center justify-center rounded text-dim transition-colors hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:cursor-grabbing"
      >
        <GripVertical size={15} />
      </button>

      {/* The width sits on a wrapper rather than on the Input. `cn` is a plain join, not
          tailwind-merge, so a `w-*` passed as className does not replace the field's own
          `w-full` -- both land on the element and `.w-full` wins on stylesheet order. The
          time box was rendering at 100% of the row and shoving everything else out past the
          card. Size the box, let the field fill it. */}
      <div className="w-[74px] flex-none">
        <Input
          aria-label={`Time for item ${index + 1}`}
          placeholder="11:00"
          value={item.time ?? ''}
          onChange={(e) => onChange({ time: e.target.value })}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Input
          aria-label={`Title for item ${index + 1}`}
          placeholder="Hymn — Amazing Grace"
          value={item.title ?? ''}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <Input
          aria-label={`Performer for item ${index + 1}`}
          placeholder="Congregation (optional)"
          value={item.performer ?? ''}
          onChange={(e) => onChange({ performer: e.target.value })}
        />
      </div>
      <IconAction label={`Remove item ${index + 1}`} onClick={onRemove}>
        <X size={15} />
      </IconAction>
    </Reorder.Item>
  );
}

function IconAction({ label, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex h-[34px] w-8 flex-none items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      {...props}
    >
      {children}
    </button>
  );
}
