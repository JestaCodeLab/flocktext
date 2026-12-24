import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fetchAdminOrganizations } from '@/api/adminOrganizations';
import { cn } from '@/lib/utils';

export interface ReassignSenderIdTarget {
  orgId: string;
  senderIdId: string;
  senderId: string;
  churchName: string;
}

export function ReassignSenderIdDialog({
  target,
  onOpenChange,
  onConfirm,
  isPending,
}: {
  target: ReassignSenderIdTarget | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (targetOrgId: string) => void;
  isPending: boolean;
}) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [selected, setSelected] = useState<{ id: string; churchName: string } | null>(null);

  useEffect(() => {
    if (target) {
      setSearch('');
      setDebounced('');
      setSelected(null);
    }
  }, [target]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const orgs = useQuery({
    queryKey: ['admin-orgs-picker', debounced],
    queryFn: () => fetchAdminOrganizations({ search: debounced || undefined, pageSize: 8 }),
    enabled: !!target,
  });
  const options = (orgs.data?.organizations ?? []).filter((o) => o.id !== target?.orgId);

  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reassign "{target?.senderId}"</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-sm text-muted-foreground">
            Currently with <span className="font-medium text-foreground">{target?.churchName || 'Untitled organization'}</span>.
            Choose the organization to move it to.
          </div>
          <div className="space-y-2">
            <Label htmlFor="reassign-org-search">Organization</Label>
            <Input
              id="reassign-org-search"
              placeholder="Search by name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="max-h-56 overflow-y-auto rounded-lg border border-border">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setSelected({ id: o.id, churchName: o.churchName })}
                className={cn(
                  'flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-secondary',
                  selected?.id === o.id && 'bg-secondary font-semibold'
                )}
              >
                <span>{o.churchName || 'Untitled organization'}</span>
                <span className="text-xs text-muted-foreground">{o.founderEmail ?? ''}</span>
              </button>
            ))}
            {options.length === 0 && (
              <div className="px-3 py-4 text-center text-sm text-muted-foreground">
                {orgs.isLoading ? 'Searching…' : 'No organizations found.'}
              </div>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            Its status and provider registration carry over unchanged. It won't be the primary sender ID on the new organization
            unless that's their first one.
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={isPending || !selected} onClick={() => selected && onConfirm(selected.id)}>
            {isPending ? 'Reassigning…' : selected ? `Move to ${selected.churchName || 'organization'}` : 'Reassign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
