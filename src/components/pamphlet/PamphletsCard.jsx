import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FileText, Plus, ChevronRight } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { useQuery } from '../../lib/useQuery';
import { day } from '../../lib/format';
import { Button } from '../ui/Button';
import { Card, CardTitle } from '../ui/Card';
import { Skeleton } from '../ui/Skeleton';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';

// The pamphlets belonging to one service, shown on its detail page. A service usually has
// exactly one, but nothing stops a second -- a shorter version for the graveside, say --
// which is the reason pamphlets are their own table rather than columns on the service.
export function PamphletsCard({ serviceId }) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const pamphlets = useQuery(
    () =>
      supabase
        .from('pamphlets')
        .select('id, template_id, created_at')
        .eq('service_id', serviceId)
        .order('created_at'),
    [serviceId]
  );

  async function create() {
    setCreating(true);
    const { data, error } = await supabase
      .from('pamphlets')
      .insert({ service_id: serviceId, template_id: 'classic-bifold' })
      .select('id')
      .single();
    setCreating(false);
    if (error) {
      toast.error("Couldn't create the pamphlet. Check your connection and try again.");
      return;
    }
    navigate(`/pamphlets/${data.id}/edit`);
  }

  const rows = pamphlets.data;

  return (
    <Card className="p-0">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
        <CardTitle>Pamphlets</CardTitle>
        {rows?.length > 0 && (
          <Button type="button" variant="secondary" onClick={create} disabled={creating}>
            <Plus size={14} /> {creating ? 'Creating…' : 'New pamphlet'}
          </Button>
        )}
      </div>

      {pamphlets.error && !rows ? (
        <ErrorState
          className="border-0 bg-transparent py-10"
          title="Couldn't load the pamphlets"
          description="Check your connection and try again."
          onRetry={pamphlets.reload}
        />
      ) : pamphlets.loading ? (
        <div className="space-y-2 p-4" aria-busy="true">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-28" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          className="border-0 bg-transparent py-10"
          icon={FileText}
          title="No pamphlets yet"
          description="Create a pamphlet to print an order of service for this family."
          action={creating ? 'Creating…' : 'Create pamphlet'}
          onAction={create}
        />
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => navigate(`/pamphlets/${p.id}/edit`)}
                className="flex w-full items-center gap-3 px-4 py-[var(--rp)] text-left transition-colors hover:bg-raised"
              >
                <FileText size={15} className="flex-none text-dim" />
                <span className="text-[13px] text-text">Classic bifold</span>
                <span className="text-[12.5px] text-dim">started {day(p.created_at)}</span>
                <ChevronRight size={15} className="ml-auto flex-none text-dim" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
