import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Users, Search, SearchX } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuery } from '../lib/useQuery';
import { toRow } from '../lib/formRow';
import { matches } from '../lib/search';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Table, Thead, Tbody, Tr, Th, Td } from '../components/ui/Table';
import { Skeleton, SkeletonRows } from '../components/ui/Skeleton';
import { Field, Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';

const emptyForm = { name: '', phone: '', email: '', relationship_to_deceased: '', address: '', notes: '' };

const CONTACT = [
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['relationship_to_deceased', 'Relationship to the deceased'],
];

export function Clients() {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState('');

  // services(count) rides along on the same request. It is what tells you whether a client
  // can be deleted before you try -- the foreign key will refuse if the count is not zero.
  const clients = useQuery(() =>
    supabase.from('clients').select('*, services(count)').order('name')
  );

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.from('clients').insert(toRow(form, Object.keys(emptyForm)));
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setShowForm(false);
    setForm(emptyForm);
    clients.reload();
    toast.success('Client added.');
  }

  const rows = clients.data;
  const visible = rows?.filter((c) =>
    matches(query, c.name, c.phone, c.email, c.relationship_to_deceased)
  );

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-text">
          Clients{' '}
          {rows === null ? (
            <Skeleton className="inline-block h-3 w-8 align-middle" />
          ) : (
            <span className="text-sm font-normal text-muted">
              ({query.trim() ? `${visible.length} of ${rows.length}` : rows.length})
            </span>
          )}
        </h2>
        <Button onClick={() => setShowForm(true)}>
          <Plus size={16} /> Add client
        </Button>
      </div>

      {/* Hidden until there is something to search. A filter bar over an empty list is
          furniture. */}
      {rows?.length > 0 && (
        <Input
          icon={Search}
          placeholder="Search by name, phone or email"
          aria-label="Search clients"
          className="w-full sm:w-[300px]"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {clients.error && !rows ? (
        <ErrorState
          title="Couldn't load the clients"
          description="Check your connection and try again."
          onRetry={clients.reload}
        />
      ) : rows?.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No clients yet"
          description="A client is the family member handling the arrangements. Add one before booking their service."
          action="Add client"
          onAction={() => setShowForm(true)}
        />
      ) : visible?.length === 0 ? (
        // Distinct from having no clients at all: the fix is to change the search, not to
        // add a record.
        <EmptyState
          icon={SearchX}
          title="Nothing matches that"
          description="No client matches the current search."
          action="Clear search"
          onAction={() => setQuery('')}
        />
      ) : (
        <Table aria-busy={clients.loading}>
          <Thead>
            <Tr>
              <Th>Name</Th>
              <Th>Phone</Th>
              <Th>Email</Th>
              <Th>Relationship</Th>
              <Th>Services</Th>
            </Tr>
          </Thead>
          <Tbody>
            {clients.loading && <SkeletonRows cols={5} rows={5} />}
            {visible?.map((c) => (
              <Tr
                key={c.id}
                onClick={() => navigate(`/clients/${c.id}`)}
                className="cursor-pointer hover:bg-raised"
              >
                <Td className="font-medium text-text">{c.name}</Td>
                <Td>{c.phone || '—'}</Td>
                <Td>{c.email || '—'}</Td>
                <Td>{c.relationship_to_deceased || '—'}</Td>
                <Td>{c.services?.[0]?.count ?? 0}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      )}

      <Modal open={showForm} onOpenChange={setShowForm} title="Add client">
        <form onSubmit={handleCreate} className="space-y-3">
          <Field label="Name">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              autoFocus
            />
          </Field>
          {CONTACT.map(([k, label]) => (
            <Field key={k} label={label}>
              <Input
                type={k === 'email' ? 'email' : 'text'}
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            </Field>
          ))}
          <Field label="Address">
            <Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Adding…' : 'Add client'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
