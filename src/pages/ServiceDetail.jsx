import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Trash2, ArrowLeft } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuery } from '../lib/useQuery';
import { toForm, toRow, isDirty } from '../lib/formRow';
import { Button } from '../components/ui/Button';
import { Card, CardTitle } from '../components/ui/Card';
import { Field, Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Select, SelectItem } from '../components/ui/Select';
import { Skeleton } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';
import { PamphletsCard } from '../components/pamphlet/PamphletsCard';
import { SlideshowCard } from '../components/slideshow/SlideshowCard';
import { PhotoUploader } from '../components/pamphlet/PhotoUploader';
import { STATUSES } from '../components/ui/Badge';

// The columns this page owns. Anything else on the row -- id, timestamps, the joined
// client name -- must not be sent back, and listing what to send is safer than listing
// what to strip.
const FIELDS = [
  'deceased_name', 'date_of_birth', 'date_of_death',
  'client_id', 'status', 'service_date', 'service_time', 'service_venue', 'officiant_name',
  'staff_notes', 'obituary_text', 'family_message', 'closing_verse',
  'closing_verse_attribution', 'family_signature',
];

const SERVICE_TEXT = [
  ['service_time', 'Time', 'Printed exactly as written — "11:00 AM", "Midday".'],
  ['service_venue', 'Venue', ''],
  ['officiant_name', 'Officiant', ''],
];

const WORDS = [
  ['obituary_text', 'Obituary', 'Leave a blank line between paragraphs.', 9],
  ['family_message', 'Message from the family', 'Printed on the back panel.', 4],
  ['closing_verse', 'Closing verse', '', 3],
];

export function ServiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [photo, setPhoto] = useState(null); // { url, position } -- outside the form's save cycle
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const service = useQuery(
    () => supabase.from('services').select('*, clients(name)').eq('id', id).single(),
    [id]
  );
  const clients = useQuery(() => supabase.from('clients').select('id, name').order('name'));

  const dirty = isDirty(form, service.data, FIELDS);
  // Read inside the effect below without making it a dependency, so hydration cannot be
  // re-triggered by the very state it writes.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (!service.data) return;
    setPhoto({ url: service.data.photo_url, position: service.data.photo_position });
    // Never overwrite unsaved typing. This effect keys on `service.data` identity, so any
    // refetch used to replace the whole form with server state -- uploading a photograph
    // silently discarded a 400-word obituary that had not been saved yet.
    if (form === null || !dirtyRef.current) setForm(toForm(service.data, FIELDS));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service.data]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('services').update(toRow(form, FIELDS)).eq('id', id);
    setSaving(false);
    if (error) {
      // The form keeps everything the user typed -- a failed save must never cost them
      // the obituary they just wrote out.
      toast.error("Couldn't save the service. Check your connection and try again.");
      return;
    }
    toast.success('Service saved.');
    service.reload();
  }

  async function handleDelete() {
    const { error } = await supabase.from('services').delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Service deleted.');
    navigate('/');
  }

  if (service.error && !service.data)
    return (
      <ErrorState
        title="Couldn't load this service"
        description="It may have been deleted, or the connection dropped. Try again, or go back to the list."
        onRetry={service.reload}
      />
    );

  if (!form)
    return (
      <>
        <Skeleton className="h-7 w-56" />
        {[0, 1, 2].map((i) => (
          <Card key={i} className="space-y-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </Card>
        ))}
      </>
    );

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <form onSubmit={handleSave} className="contents">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link to="/" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-text">
            <ArrowLeft size={13} /> Services
          </Link>
          <h2 className="truncate text-xl font-semibold text-text">{service.data.deceased_name}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> Delete
          </Button>
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
          </Button>
        </div>
      </div>

      <Card className="space-y-3">
        <CardTitle>The deceased</CardTitle>
        <Field label="Full name">
          <Input value={form.deceased_name} onChange={set('deceased_name')} required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date of birth">
            <Input type="date" value={form.date_of_birth} onChange={set('date_of_birth')} />
          </Field>
          <Field label="Date of death">
            <Input type="date" value={form.date_of_death} onChange={set('date_of_death')} />
          </Field>
        </div>
        {/* Outside the form's save cycle: the upload commits the moment it succeeds, so a
            Save button would leave an orphaned object in the bucket every time someone
            uploaded and then navigated away. as="div" because it holds several controls. */}
        <Field as="div" label="Photograph" hint="Optional. Centre-cropped to a circle on the cover.">
          <PhotoUploader
            serviceId={id}
            photoUrl={photo?.url}
            photoPosition={photo?.position}
            onChange={(url, position) => setPhoto({ url, position })}
          />
        </Field>
      </Card>

      <Card className="space-y-3">
        <CardTitle>The service</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field as="div" label="Family contact">
            <Select
              value={form.client_id}
              onValueChange={(client_id) => setForm({ ...form, client_id })}
              placeholder="Choose a client"
            >
              {clients.data?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </Select>
          </Field>
          <Field as="div" label="Status">
            <Select value={form.status} onValueChange={(status) => setForm({ ...form, status })}>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={form.service_date} onChange={set('service_date')} />
          </Field>
          {SERVICE_TEXT.map(([k, label, hint]) => (
            <Field key={k} label={label} hint={hint}>
              <Input value={form[k]} onChange={set(k)} />
            </Field>
          ))}
        </div>
        <Field label="Staff notes" hint="Pallbearers, organist, anyone else working the service.">
          <Textarea rows={3} value={form.staff_notes} onChange={set('staff_notes')} />
        </Field>
      </Card>

      <Card className="space-y-3">
        <CardTitle>Words for the pamphlet</CardTitle>
        {WORDS.map(([k, label, hint, rows]) => (
          <Field key={k} label={label} hint={hint}>
            <Textarea rows={rows} value={form[k]} onChange={set(k)} />
          </Field>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Verse attribution" hint='Printed as "— Mary Elizabeth Frye".'>
            <Input value={form.closing_verse_attribution} onChange={set('closing_verse_attribution')} />
          </Field>
          <Field label="Family signature" hint='Usually "The Whitfield Family".'>
            <Input value={form.family_signature} onChange={set('family_signature')} />
          </Field>
        </div>
      </Card>

      <PamphletsCard serviceId={id} />

      <SlideshowCard serviceId={id} />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        confirmWord="delete"
        confirmLabel="Delete service"
        title={`Delete ${service.data.deceased_name}?`}
        description="This removes the service and every pamphlet made from it. It cannot be undone."
        onConfirm={handleDelete}
      />
    </form>
  );
}
