import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuery } from '../lib/useQuery';
import { resolvePamphletData } from '../components/pamphlet/resolvePamphletData';
import { PamphletForm } from '../components/pamphlet/PamphletForm';
import { PamphletPreview } from '../components/pamphlet/PamphletPreview';
import { PamphletPdfButton } from '../components/pamphlet/PamphletPdfButton';
import { OrderOfServiceEditor } from '../components/pamphlet/OrderOfServiceEditor';
import { usePanelOverflow, SCALED_PANELS } from '../components/pamphlet/usePanelOverflow';
import { nextTextScale } from '../components/pamphlet/textScale';
import { OverflowWarning } from '../components/pamphlet/PamphletForm';
import { Button } from '../components/ui/Button';
import { Card, CardTitle } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';

// `_k` exists only in the browser, so a row keeps its identity and its focus through a
// reorder. It must never reach the database.
const withKeys = (items) =>
  (Array.isArray(items) ? items : []).map((it) => ({ ...it, _k: crypto.randomUUID() }));
const stripKeys = (items) => items.map(({ _k, ...rest }) => rest);

export function PamphletEditor() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [overrides, setOverrides] = useState(null);
  const [order, setOrder] = useState(null);
  // A pamphlet column, not a service one -- see the note on it in 002_builder_additions.sql.
  const [textScale, setTextScale] = useState(1);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [saveError, setSaveError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // True from the first keystroke until a save lands. Drives both the autosave timer and
  // the navigate-away warning, so the two can never disagree about whether work is at risk.
  const unsaved = useRef(false);
  // Setting saveState re-runs the autosave effect, which would arm a second timer while
  // the first request is still in flight -- on any save slower than the 800ms debounce
  // that means two writes racing. The effect re-arms itself when this clears.
  const inFlight = useRef(false);

  // What the user has typed most recently, readable from inside an in-flight save without
  // making it a dependency of the autosave effect.
  const latest = useRef({ overrides, order, textScale });
  latest.current = { overrides, order, textScale };

  // The running order last known to be in the database. Compared before every save so a
  // pamphlet-only edit does not rewrite services.order_of_service -- with two pamphlets on
  // one service, that whole-array replace silently deleted whatever the other one added.
  const savedOrder = useRef(null);

  const pamphlet = useQuery(
    () => supabase.from('pamphlets').select('*, services(*)').eq('id', id).single(),
    [id]
  );
  const service = pamphlet.data?.services;
  // Held in a ref for the unmount flush below, which runs after the query state is gone.
  const serviceId = useRef(null);
  if (service?.id) serviceId.current = service.id;

  useEffect(() => {
    if (!pamphlet.data) return;
    setOverrides(pamphlet.data.field_overrides || {});
    setOrder(withKeys(service?.order_of_service));
    savedOrder.current = JSON.stringify(service?.order_of_service ?? []);
    setTextScale(Number(pamphlet.data.text_scale) || 1);
  }, [pamphlet.data, service]);

  // Autosave. Debounced so typing is never blocked, and never a modal on failure -- the
  // status line says what happened and the timer tries again.
  useEffect(() => {
    if (!unsaved.current || overrides === null || inFlight.current) return;
    const delay = saveState === 'error' ? 4000 : 800;
    const timer = setTimeout(async () => {
      inFlight.current = true;
      setSaveState('saving');
      const stripped = stripKeys(order);
      const orderChanged = JSON.stringify(stripped) !== savedOrder.current;
      const [p, s] = await Promise.all([
        supabase.from('pamphlets').update({ field_overrides: overrides, text_scale: textScale }).eq('id', id),
        orderChanged
          ? supabase.from('services').update({ order_of_service: stripped }).eq('id', service.id)
          : Promise.resolve({ error: null }),
      ]);
      inFlight.current = false;
      if (p.error || s.error) {
        const failure = p.error || s.error;
        // The status line is deliberately quiet, which left the cause of a failed save --
        // a column the database has not got, an expired token -- visible nowhere at all.
        console.error('[pamphlet autosave]', failure);
        setSaveError(failure.message);
        setSaveState('error');
        return;
      }
      if (orderChanged) savedOrder.current = JSON.stringify(stripped);
      // Only clear if nothing was typed while the request was in the air -- otherwise the
      // newer keystrokes would be marked saved without ever having been sent.
      if (
        overrides === latest.current.overrides &&
        order === latest.current.order &&
        textScale === latest.current.textScale
      ) {
        unsaved.current = false;
        setSavedAt(new Date());
      }
      setSaveState('saved');
    }, delay);
    return () => clearTimeout(timer);
  }, [overrides, order, textScale, saveState, id, service]);

  useEffect(() => {
    const warn = (e) => {
      if (unsaved.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // React Router unmounts this component without ever firing beforeunload, so an edit made
  // inside the debounce window used to vanish when someone clicked the sidebar. Fire the
  // pending write on the way out instead of warning about it -- the request outlives the
  // component, and there is nothing for the operator to decide.
  useEffect(() => {
    return () => {
      if (!unsaved.current) return;
      const { overrides: o, order: r, textScale: t } = latest.current;
      if (!o) return;
      const stripped = stripKeys(r ?? []);
      supabase.from('pamphlets').update({ field_overrides: o, text_scale: t }).eq('id', id).then(() => {});
      if (JSON.stringify(stripped) !== savedOrder.current && serviceId.current) {
        supabase.from('services').update({ order_of_service: stripped }).eq('id', serviceId.current).then(() => {});
      }
    };
  }, [id]);

  // Measured off the live preview rather than modelled, so the warning can never disagree
  // with what is on screen. Declared here, above the early returns, because a hook cannot
  // sit behind a conditional.
  const previewRef = useRef(null);
  const overflow = usePanelOverflow(previewRef, [overrides, order, textScale]);

  const edit = (setter) => (value) => {
    unsaved.current = true;
    setter(value);
  };

  // Shrink to fit. Steps the scale down one offered size at a time and re-reads the real
  // overflow after each step, rather than computing a scale from the pixels over: the
  // panels also carry display type and mm margins that do not scale with the flowing copy,
  // so the arithmetic answer overshoots and the pamphlet comes out smaller than it needed
  // to be.
  //
  // It writes the custom property straight onto the node and reads scrollHeight back, which
  // forces the relayout synchronously, so the whole search resolves inside the click.
  // Driving it off the measured `overflow` state instead would step again on last render's
  // numbers and overshoot for a different reason. React writes the same final value on the
  // re-render that setTextScale causes, so the two never disagree.
  function shrinkToFit() {
    const root = previewRef.current?.querySelector('.pamphlet');
    if (!root) return;
    const panels = SCALED_PANELS.map((p) => root.querySelector(`[data-panel="${p}"]`)).filter(Boolean);
    const clipped = () => panels.some((el) => el.scrollHeight - el.clientHeight > 1);

    let scale = textScale;
    // Terminates on the list being finite and strictly decreasing -- see textScale.js.
    for (let next = nextTextScale(scale); clipped() && next !== undefined; next = nextTextScale(scale)) {
      scale = next;
      root.style.setProperty('--pamphlet-text', scale);
    }
    // Still clipped at the floor is a real outcome and not a failure to report: the panel's
    // overflow warning is measured from this same DOM, so it stays up and keeps saying the
    // only thing left to do, which is shorten the text.
    if (scale !== textScale) edit(setTextScale)(scale);
  }

  async function handleDelete() {
    const { error } = await supabase.from('pamphlets').delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    unsaved.current = false; // or the beforeunload warning fires on the way out
    toast.success('Pamphlet deleted.');
    navigate(`/services/${service.id}`);
  }

  if (pamphlet.error && !pamphlet.data)
    return (
      <ErrorState
        title="Couldn't load this pamphlet"
        description="It may have been deleted, or the connection dropped. Try again, or go back to the service."
        onRetry={pamphlet.reload}
      />
    );

  if (!overrides || !order)
    return (
      <>
        <Skeleton className="h-7 w-64" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="space-y-3">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
          <Skeleton className="aspect-[297/210] w-full" />
        </div>
      </>
    );

  // The preview reads the live order and the live text scale, not the saved ones -- adding
  // a hymn shows up before the 800ms timer has run.
  const data = resolvePamphletData(
    { ...service, order_of_service: stripKeys(order) },
    { field_overrides: overrides, text_scale: textScale }
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={`/services/${service.id}`}
            className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-text"
          >
            <ArrowLeft size={13} /> {service.deceased_name || 'Service'}
          </Link>
          <div className="flex items-baseline gap-3">
            <h2 className="truncate text-xl font-semibold text-text">Pamphlet</h2>
            <SaveStatus state={saveState} at={savedAt} error={saveError} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> Delete
          </Button>
          <PamphletPdfButton data={data} />
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* ponytail: the two panes stack below lg rather than collapsing the preview into a
            sticky bottom sheet. A sheet is a lot of machinery for a screen where scrolling
            already works; build it if the phone layout is genuinely used. */}
        <div className="space-y-5">
          <PamphletForm
            service={service}
            overrides={overrides}
            onChange={edit(setOverrides)}
            textScale={textScale}
            onTextScaleChange={edit(setTextScale)}
            onShrinkToFit={shrinkToFit}
            overflow={overflow}
          />
          <Card className="space-y-3">
            <CardTitle>Order of service</CardTitle>
            <p className="text-xs text-muted">
              This is the running order for the service itself, so it is saved to the service
              rather than to this pamphlet.
            </p>
            {overflow.order && <OverflowWarning px={overflow.order} textScale={textScale} />}
            <OrderOfServiceEditor items={order} onChange={edit(setOrder)} />
          </Card>
        </div>

        <PamphletPreview data={data} rootRef={previewRef} className="lg:sticky lg:top-[70px]" />
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        confirmWord="delete"
        confirmLabel="Delete pamphlet"
        title="Delete this pamphlet?"
        description="The service and its order of service are kept. Only this pamphlet's own edits are lost."
        onConfirm={handleDelete}
      />
    </>
  );
}

// Quiet, never a toast and never a modal: a save failure here is not something to interrupt
// someone mid-sentence about, and the retry is already running.
function SaveStatus({ state, at, error }) {
  if (state === 'saving') return <span className="text-[12px] text-dim">Saving…</span>;
  if (state === 'error')
    return (
      // The message is a tooltip rather than a line of copy: it is Postgres's wording, for
      // whoever is debugging, not something to put in front of an operator mid-sentence.
      <span title={error || undefined} className="text-[12px] text-warn">
        Couldn&rsquo;t save — retrying
      </span>
    );
  if (state === 'saved' && at)
    return (
      <span className="text-[12px] text-dim">
        Saved {at.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}
      </span>
    );
  return null;
}
