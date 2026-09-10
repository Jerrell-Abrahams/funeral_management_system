import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Trash2, ArrowLeft } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuery } from '../lib/useQuery';
import { toForm, toRow, isDirty } from '../lib/formRow';
import { day } from '../lib/format';
import { Button } from '../components/ui/Button';
import { Card, CardTitle } from '../components/ui/Card';
import { Field, Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Table, Thead, Tbody, Tr, Th, Td } from '../components/ui/Table';
import { Skeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';

const FIELDS = ['name', 'phone', 'email', 'relationship_to_deceased', 'address', 'notes'];

const CONTACT = [
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['relationship_to_deceased', 'Relationship to the deceased'],
];

export function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const client = useQuery(() => supabase.from('clients').select('*').eq('id', id).single(), [id]);
  const services = useQuery(
    () =>
      supabase
        .from('services')
        .select('id, deceased_name, service_date, status')
        .eq('client_id', id)
        .order('service_date', { ascending: false, nullsFirst: false }),
    [id]
  );

  useEffect(() => {
    if (client.data) setForm(toForm(client.data, FIELDS));
  }, [client.data]);

  const dirty = isDirty(form, client.data, FIELDS);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('clients').update(toRow(form, FIELDS)).eq('id', id);
    setSaving(false);
    if (error) {
      toast.error("Couldn't save the client. Check your connection and try again.");
      return;
    }
    toast.success('Client saved.');
    client.reload();
  }

  async function handleDelete() {
    const { error } = await supabase.from('clients').delete().eq('id', id);
    if (error) {
      // 23503 is the foreign-key violation raised by services.client_id's ON DELETE
      // RESTRICT. The database refuses so the app does not have to check first -- and
      // cannot be raced into deleting a client between the check and the delete.
      toast.error(
        error.code === '23503'
          ? 'This client still has services. Delete or reassign those first.'
          : error.message
      );
      return;
    }
    toast.success('Client deleted.');
    navigate('/clients');
  }

  if (client.error && !client.data)
    return (
      <ErrorState
        title="Couldn't load this client"
        description="They may have been deleted, or the connection dropped. Try again, or go back to the list."
        onRetry={client.reload}
      />
    );

  if (!form)
    return (
      <>
        <Skeleton className="h-7 w-48" />
        <Card className="space-y-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </Card>
      </>
    );

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const rows = services.data;

  return (
    <>
      <form onSubmit={handleSave} className="contents">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Link to="/clients" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-text">
              <ArrowLeft size={13} /> Clients
            </Link>
            <h2 className="truncate text-xl font-semibold text-text">{client.data.name}</h2>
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
          <CardTitle>Contact</CardTitle>
          <Field label="Name">
            <Input value={form.name} onChange={set('name')} required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {CONTACT.map(([k, label]) => (
              <Field key={k} label={label}>
                <Input type={k === 'email' ? 'email' : 'text'} value={form[k]} onChange={set(k)} />
              </Field>
            ))}
          </div>
          <Field label="Address">
            <Textarea rows={2} value={form.address} onChange={set('address')} />
          </Field>
          <Field label="Notes" hint="Anything the family has asked for that does not belong on the pamphlet.">
            <Textarea rows={3} value={form.notes} onChange={set('notes')} />
          </Field>
        </Card>
      </form>

      <Card className="p-0">
        <div className="border-b border-border px-4 py-3.5">
          <CardTitle>Their services</CardTitle>
        </div>
        {services.error && !rows ? (
          <p className="px-4 py-6 text-center text-[13px] text-muted">
            Couldn&rsquo;t load their services.{' '}
            <button type="button" onClick={services.reload} className="text-accent">
              Try again
            </button>
          </p>
        ) : rows?.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-muted">
            No services for this client yet.
          </p>
        ) : (
          <Table className="rounded-none border-0">
            <Thead>
              <Tr>
                <Th>Name</Th>
                <Th>Service date</Th>
                <Th>Status</Th>
              </Tr>
            </Thead>
            <Tbody>
              {services.loading && (
                <Tr>
                  <Td colSpan={3}>
                    <Skeleton className="h-3 w-40" />
                  </Td>
                </Tr>
              )}
              {rows?.map((s) => (
                <Tr
                  key={s.id}
                  onClick={() => navigate(`/services/${s.id}`)}
                  className="cursor-pointer hover:bg-raised"
                >
                  <Td className="font-medium text-text">{s.deceased_name}</Td>
                  <Td>{day(s.service_date)}</Td>
                  <Td>
                    <StatusBadge status={s.status} />
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        confirmLabel="Delete client"
        title={`Delete ${client.data.name}?`}
        description="This removes their contact details. Clients with services cannot be deleted."
        onConfirm={handleDelete}
      />
    </>
  );
}
