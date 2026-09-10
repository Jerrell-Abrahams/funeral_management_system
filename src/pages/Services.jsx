import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, CalendarDays, Search, SearchX } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuery } from '../lib/useQuery';
import { matches } from '../lib/search';
import { day } from '../lib/format';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Table, Thead, Tbody, Tr, Th, Td } from '../components/ui/Table';
import { Skeleton, SkeletonRows } from '../components/ui/Skeleton';
import { Field, Input } from '../components/ui/Input';
import { Select, SelectItem } from '../components/ui/Select';
import { StatusBadge, STATUSES } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';

const emptyForm = { deceased_name: '', client_id: '', service_date: '' };

export function Services() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [newClientName, setNewClientName] = useState(null); // null = pick an existing one
  const [submitting, setSubmitting] = useState(false);
  // Holds the id of a client created by a submit whose service insert then failed, so a
  // retry reuses that client instead of inserting "Pieter Fourie" a second and third time.
  const createdClient = useRef(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');

  // Opened from the header button on any other screen. The param is stripped immediately
  // so refreshing or navigating back does not reopen the form over your work.
  useEffect(() => {
    if (!params.has('new')) return;
    setShowForm(true);
    setParams({}, { replace: true });
  }, [params, setParams]);

  // Ordered to match the services_service_date_idx index. Undated services are still being
  // planned and sort last -- they have no date to be near the top of.
  const services = useQuery(() =>
    supabase
      .from('services')
      .select('*, clients(name)')
      .order('service_date', { ascending: false, nullsFirst: false })
  );

  const clients = useQuery(() => supabase.from('clients').select('id, name').order('name'));

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);

    // Taking a service over the phone means you have the family contact's name and not
    // much else. Making that a trip to another screen and back is the friction that gets
    // an app worked around, so the client can be created right here.
    let clientId = form.client_id;
    if (newClientName !== null) {
      if (createdClient.current) {
        clientId = createdClient.current;
      } else {
        const { data, error } = await supabase
          .from('clients')
          .insert({ name: newClientName.trim() })
          .select('id')
          .single();
        if (error) {
          setSubmitting(false);
          toast.error("Couldn't add the client. Check your connection and try again.");
          return;
        }
        clientId = data.id;
        createdClient.current = clientId;
      }
    }

    // An untouched <input type="date"> reads as '', and Postgres rejects '' for a date
    // column outright -- it has to be a real null.
    const { data, error } = await supabase
      .from('services')
      .insert({ ...form, client_id: clientId, service_date: form.service_date || null })
      .select('id')
      .single();
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    createdClient.current = null;
    // Straight to the detail page: creating a service records three fields, and the other
    // twelve are the actual work. Landing back on the list would just mean finding the row
    // you only just made and clicking it.
    navigate(`/services/${data.id}`);
  }

  const rows = services.data;
  const visible = rows?.filter(
    (s) =>
      (status === 'all' || s.status === status) &&
      matches(query, s.deceased_name, s.clients?.name, s.service_venue)
  );
  const filtering = query.trim() !== '' || status !== 'all';

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-text">
          Services{' '}
          {rows === null ? (
            <Skeleton className="inline-block h-3 w-8 align-middle" />
          ) : (
            <span className="text-sm font-normal text-muted">
              ({filtering ? `${visible.length} of ${rows.length}` : rows.length})
            </span>
          )}
        </h2>
        <Button onClick={() => setShowForm(true)}>
          <Plus size={16} /> Add service
        </Button>
      </div>

      {/* Hidden until there is something to search. A filter bar over an empty list is
          furniture. */}
      {rows?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            icon={Search}
            placeholder="Search by name, family or venue"
            aria-label="Search services"
            className="w-full sm:w-[300px]"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select value={status} onValueChange={setStatus} className="w-[150px]">
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </Select>
        </div>
      )}

      {services.error && !rows ? (
        <ErrorState
          title="Couldn't load the services"
          description="Check your connection and try again."
          onRetry={services.reload}
        />
      ) : rows?.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No services yet"
          description="Add a service to record the arrangements for a family and build their pamphlet."
          action="Add service"
          onAction={() => setShowForm(true)}
        />
      ) : visible?.length === 0 ? (
        // Distinct from having no services at all: the fix here is to change the filter,
        // not to add a record.
        <EmptyState
          icon={SearchX}
          title="Nothing matches that"
          description="No service matches the current search and status filter."
          action="Clear filters"
          onAction={() => {
            setQuery('');
            setStatus('all');
          }}
        />
      ) : (
        <Table aria-busy={services.loading}>
          <Thead>
            <Tr>
              <Th>Name</Th>
              <Th>Family contact</Th>
              <Th>Service date</Th>
              <Th>Status</Th>
            </Tr>
          </Thead>
          <Tbody>
            {services.loading && <SkeletonRows cols={4} rows={5} />}
            {visible?.map((s) => (
              <Tr
                key={s.id}
                onClick={() => navigate(`/services/${s.id}`)}
                className="cursor-pointer hover:bg-raised"
              >
                <Td className="font-medium text-text">{s.deceased_name}</Td>
                <Td>{s.clients?.name}</Td>
                <Td>{day(s.service_date)}</Td>
                <Td>
                  <StatusBadge status={s.status} />
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      )}

      <Modal
        open={showForm}
        onOpenChange={(next) => {
          if (!next) createdClient.current = null;
          setShowForm(next);
        }}
        title="Add service"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <Field label="Name of the deceased">
            <Input
              value={form.deceased_name}
              onChange={(e) => setForm({ ...form, deceased_name: e.target.value })}
              required
              autoFocus
            />
          </Field>

          <Field
            as="div"
            label="Family contact"
            hint="The family member handling the arrangements."
          >
            {newClientName === null ? (
              <div className="space-y-1.5">
                <Select
                  value={form.client_id}
                  onValueChange={(client_id) => setForm({ ...form, client_id })}
                  placeholder="Choose a client"
                  disabled={!clients.data?.length}
                >
                  {clients.data?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </Select>
                <button
                  type="button"
                  onClick={() => setNewClientName('')}
                  className="text-[12px] font-normal text-accent hover:underline"
                >
                  {clients.data?.length ? 'Or add a new client' : 'Add the first client'}
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Input
                  placeholder="Their name"
                  aria-label="New client name"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  autoFocus
                />
                <p className="text-[11px] font-normal text-dim">
                  Their phone number and the rest can be filled in later under Clients.
                </p>
                <button
                  type="button"
                  onClick={() => setNewClientName(null)}
                  className="text-[12px] font-normal text-accent hover:underline"
                >
                  Choose an existing client instead
                </button>
              </div>
            )}
          </Field>

          <Field label="Service date" hint="Leave blank while the date is still being arranged.">
            <Input
              type="date"
              value={form.service_date}
              onChange={(e) => setForm({ ...form, service_date: e.target.value })}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            {/* Radix Select is not a native form control, so `required` cannot police it --
                the button stays disabled until one of the two paths has a value. */}
            <Button
              type="submit"
              disabled={submitting || (newClientName === null ? !form.client_id : !newClientName.trim())}
            >
              {submitting ? 'Adding…' : 'Add service'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
