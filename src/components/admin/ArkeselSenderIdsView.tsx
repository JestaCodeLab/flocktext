import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { BadgeCheck, CircleDashed, Hourglass, RefreshCw, Send, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { MobileList, MobileListCard, MobileListEmpty, MobileListRow } from '@/components/admin/MobileRecordList';
import {
  fetchSmsProvider,
  fetchArkeselSenderIds,
  registerAllArkeselSenderIds,
  syncArkeselSenderIds,
  registerArkeselSenderId,
  checkArkeselSenderId,
  type ArkeselSenderOverview,
  type ArkeselSenderStatus,
} from '@/api/adminSmsProvider';
import { apiErrorMessage } from '@/api/client';
import { cn } from '@/lib/utils';

type Item = ArkeselSenderOverview['items'][number];
type TabKey = 'pending' | 'approved' | 'rejected' | 'not_submitted';

const PAGE_SIZE = 15;

const TRIGGER_CLASS = 'data-active:text-primary data-active:font-bold data-active:after:bg-primary';

const STATUS_LABEL: Record<ArkeselSenderStatus, string> = {
  not_submitted: 'Not submitted',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  block: 'Blocked',
  unknown: 'Unknown',
};
const STATUS_VARIANT: Record<ArkeselSenderStatus, 'default' | 'secondary' | 'destructive'> = {
  not_submitted: 'secondary',
  pending: 'secondary',
  approved: 'default',
  rejected: 'destructive',
  block: 'destructive',
  unknown: 'secondary',
};

// e.g. "22 Dec 2026, 5:04 PM"
function formatDateTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

export function ArkeselSenderIdsView() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('pending');
  const [pages, setPages] = useState<Partial<Record<TabKey, number>>>({});

  const provider = useQuery({ queryKey: ['admin-sms-provider'], queryFn: fetchSmsProvider });
  const overview = useQuery({ queryKey: ['admin-arkesel-sender-ids'], queryFn: fetchArkeselSenderIds });
  const configured = provider.data?.providers.arkesel.configured ?? false;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-arkesel-sender-ids'] });

  const registerAll = useMutation({
    mutationFn: registerAllArkeselSenderIds,
    onSuccess: (res) => {
      invalidate();
      if (res.failed.length) toast.error(`${res.submitted.length} submitted, ${res.failed.length} failed (${res.failed[0].senderId}: ${res.failed[0].error})`);
      else toast.success(`${res.submitted.length} sender ID${res.submitted.length === 1 ? '' : 's'} submitted to Arkesel.`);
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const refreshPending = useMutation({
    mutationFn: syncArkeselSenderIds,
    onSuccess: (res) => {
      invalidate();
      if (res.failed) toast.error(`Checked ${res.checked}, ${res.failed} could not be checked.`);
      else if (res.remaining) toast.success(`Checked ${res.checked}. ${res.remaining} more - click refresh again.`);
      else toast.success(res.checked ? `Checked ${res.checked} sender ID${res.checked === 1 ? '' : 's'} with Arkesel.` : 'Nothing pending to check.');
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const registerOne = useMutation({
    mutationFn: (item: Item) => registerArkeselSenderId(item.senderId),
    onSuccess: () => {
      toast.success('Submitted to Arkesel.');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const checkOne = useMutation({
    mutationFn: (item: Item) => checkArkeselSenderId(item.senderId),
    onSuccess: () => invalidate(),
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const items = overview.data?.items ?? [];
  const pending = items.filter((i) => i.arkeselStatus === 'pending' || i.arkeselStatus === 'unknown');
  const approved = items.filter((i) => i.arkeselStatus === 'approved');
  const rejected = items.filter((i) => i.arkeselStatus === 'rejected' || i.arkeselStatus === 'block');
  const notSubmitted = items.filter((i) => i.arkeselStatus === 'not_submitted');

  const TABS: { key: TabKey; label: string; icon: LucideIcon; rows: Item[] }[] = [
    { key: 'pending', label: 'Pending', icon: Hourglass, rows: pending },
    { key: 'approved', label: 'Approved', icon: BadgeCheck, rows: approved },
    { key: 'rejected', label: 'Rejected', icon: XCircle, rows: rejected },
    { key: 'not_submitted', label: 'Not submitted', icon: CircleDashed, rows: notSubmitted },
  ];

  function rowAction(item: Item) {
    if (item.arkeselStatus === 'not_submitted') {
      return (
        <Button size="sm" variant="outline" disabled={!configured || registerOne.isPending} onClick={() => registerOne.mutate(item)}>
          <Send className="h-3.5 w-3.5" /> Register
        </Button>
      );
    }
    if (item.arkeselStatus === 'pending' || item.arkeselStatus === 'unknown') {
      return (
        <Button size="sm" variant="outline" disabled={!configured || checkOne.isPending} onClick={() => checkOne.mutate(item)}>
          <RefreshCw className="h-3.5 w-3.5" /> Check status
        </Button>
      );
    }
    return null;
  }

  function renderTable(tabKey: TabKey, allRows: Item[], emptyLabel: string) {
    const page = Math.min(pages[tabKey] ?? 1, Math.max(1, Math.ceil(allRows.length / PAGE_SIZE)));
    const rows = allRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return (
      <div>
        <MobileList className="mb-7">
          {rows.map((i) => (
            <MobileListCard key={i.senderId}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <span className="font-semibold">{i.senderId}</span>
                {rowAction(i)}
              </div>
              <MobileListRow label="Church" value={i.organizationName || '—'} />
              <MobileListRow label="Status" value={<Badge variant={STATUS_VARIANT[i.arkeselStatus]}>{STATUS_LABEL[i.arkeselStatus]}</Badge>} />
              <MobileListRow label="Arkesel note" value={i.comment || '—'} />
              <MobileListRow label="Last checked" value={formatDateTime(i.lastCheckedAt)} />
            </MobileListCard>
          ))}
        </MobileList>
        {rows.length === 0 && <MobileListEmpty>{emptyLabel}</MobileListEmpty>}

        <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary hover:bg-secondary">
                <TableHead>Sender ID</TableHead>
                <TableHead>Church</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Arkesel note</TableHead>
                <TableHead>Last checked</TableHead>
                <TableHead className="w-0">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((i) => (
                <TableRow key={i.senderId}>
                  <TableCell className="font-semibold">{i.senderId}</TableCell>
                  <TableCell>{i.organizationName || '—'}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[i.arkeselStatus]}>{STATUS_LABEL[i.arkeselStatus]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[260px] truncate text-muted-foreground">{i.comment || '—'}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(i.lastCheckedAt)}</TableCell>
                  <TableCell>{rowAction(i)}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    {emptyLabel}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <PaginationControls page={page} total={allRows.length} pageSize={PAGE_SIZE} onPageChange={(n) => setPages((p) => ({ ...p, [tabKey]: n }))} />
      </div>
    );
  }

  return (
    <div>
      {!configured && provider.data && (
        <div className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          ARKESEL_API_KEY isn't set on the server, so statuses below are only what was last saved. Registering and checking are disabled until it is.
        </div>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <div className="mb-6 overflow-x-auto border-b">
          <TabsList variant="line" className="group-data-[orientation=horizontal]/tabs:h-auto min-w-0 justify-start gap-6 p-0">
            {TABS.map((t) => (
              <TabsTrigger key={t.key} value={t.key} className={cn('h-auto px-0 py-3', TRIGGER_CLASS)}>
                <t.icon className="h-3.5 w-3.5" /> {t.label} ({t.rows.length})
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="pending">
          <div className="mb-4 flex justify-end">
            <Button variant="outline" size="sm" disabled={!configured || refreshPending.isPending} onClick={() => refreshPending.mutate()}>
              <RefreshCw className={cn('h-3.5 w-3.5', refreshPending.isPending && 'animate-spin')} />
              {refreshPending.isPending ? 'Refreshing…' : 'Refresh statuses'}
            </Button>
          </div>
          {renderTable('pending', pending, 'Nothing pending on Arkesel.')}
        </TabsContent>
        <TabsContent value="approved">{renderTable('approved', approved, 'No sender IDs approved on Arkesel yet.')}</TabsContent>
        <TabsContent value="rejected">{renderTable('rejected', rejected, 'No sender IDs rejected by Arkesel.')}</TabsContent>
        <TabsContent value="not_submitted">
          <div className="mb-4 flex justify-end">
            <Button size="sm" disabled={!configured || registerAll.isPending || notSubmitted.length === 0} onClick={() => registerAll.mutate()}>
              <Send className="h-3.5 w-3.5" /> {registerAll.isPending ? 'Submitting…' : `Register all ${notSubmitted.length} on Arkesel`}
            </Button>
          </div>
          {renderTable('not_submitted', notSubmitted, 'Every approved sender ID has been submitted to Arkesel.')}
        </TabsContent>
      </Tabs>
    </div>
  );
}
