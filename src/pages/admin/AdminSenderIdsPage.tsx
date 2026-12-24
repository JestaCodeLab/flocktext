import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Pencil,
  Send,
  X,
  RefreshCw,
  ShieldCheck,
  CircleCheck,
  MoreVertical,
  RotateCcw,
  Trash2,
  ExternalLink,
  Hourglass,
  BadgeCheck,
  XCircle,
  ArrowRightLeft,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { RejectSenderIdDialog } from '@/components/admin/RejectSenderIdDialog';
import { EditSenderIdDialog, type EditSenderIdTarget } from '@/components/admin/EditSenderIdDialog';
import { ReassignSenderIdDialog, type ReassignSenderIdTarget } from '@/components/admin/ReassignSenderIdDialog';
import { DeleteSenderIdPermanentlyDialog } from '@/components/admin/DeleteSenderIdPermanentlyDialog';
import { ArkeselSenderIdsView } from '@/components/admin/ArkeselSenderIdsView';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { MobileList, MobileListCard, MobileListEmpty, MobileListRow } from '@/components/admin/MobileRecordList';
import {
  fetchAllSenderIds,
  registerSenderId,
  markSenderIdRegistered,
  approveSenderId,
  rejectSenderId,
  editSenderId,
  checkBmsStatus,
  restoreSenderId,
  permanentlyDeleteSenderId,
  reassignSenderId,
} from '@/api/adminSenderIds';
import { apiErrorMessage } from '@/api/client';
import { senderIdStatusLabel, senderIdStatusVariant, isBmsRejected } from '@/lib/senderIdStatus';
import { cn } from '@/lib/utils';
import type { AdminSenderIdRow } from '@/types/admin';

type ProviderTab = 'bms' | 'arkesel';
type ReviewTabKey = 'pending' | 'approved' | 'rejected' | 'deleted';

const PAGE_SIZE = 15;

const TRIGGER_CLASS = 'data-active:text-primary data-active:font-bold data-active:after:bg-primary';

export function AdminSenderIdsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const all = useQuery({ queryKey: ['admin-sender-ids-all'], queryFn: fetchAllSenderIds });

  const [provider, setProvider] = useState<ProviderTab>('bms');
  const [activeTab, setActiveTab] = useState<ReviewTabKey>('pending');
  const [pages, setPages] = useState<Partial<Record<ReviewTabKey, number>>>({});
  const [rejectTarget, setRejectTarget] = useState<AdminSenderIdRow | null>(null);
  const [editTarget, setEditTarget] = useState<(EditSenderIdTarget & { orgId: string }) | null>(null);
  const [reassignTarget, setReassignTarget] = useState<ReassignSenderIdTarget | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<AdminSenderIdRow | null>(null);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin-sender-ids-all'] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard-summary'] });
  }

  const register = useMutation({
    mutationFn: (row: AdminSenderIdRow) => registerSenderId(row.orgId, row.senderIdId),
    onSuccess: () => {
      toast.success('Submitted to the SMS provider for registration.');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not register this sender ID with the SMS provider.')),
  });

  const markRegistered = useMutation({
    mutationFn: (row: AdminSenderIdRow) => markSenderIdRegistered(row.orgId, row.senderIdId),
    onSuccess: () => {
      toast.success('Marked as already registered with the SMS provider.');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const reject = useMutation({
    mutationFn: (reason: string) => rejectSenderId(rejectTarget!.orgId, rejectTarget!.senderIdId, reason),
    onSuccess: () => {
      toast.success('Rejected.');
      setRejectTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const sync = useMutation({
    mutationFn: (row: AdminSenderIdRow) => checkBmsStatus(row.orgId, row.senderIdId),
    onSuccess: () => invalidate(),
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  // Re-checks every sender ID that's been submitted to BMS and is waiting on it, one at
  // a time (a failure on one doesn't stop the rest), then reloads the list.
  const refreshPending = useMutation({
    mutationFn: async (targets: AdminSenderIdRow[]) => {
      let failed = 0;
      for (const row of targets) {
        try {
          await checkBmsStatus(row.orgId, row.senderIdId);
        } catch {
          failed += 1;
        }
      }
      return { checked: targets.length - failed, failed };
    },
    onSuccess: ({ checked, failed }) => {
      invalidate();
      if (failed) toast.error(`Checked ${checked}, ${failed} could not be checked with the SMS provider.`);
      else toast.success(checked ? `Checked ${checked} sender ID${checked === 1 ? '' : 's'} with the SMS provider.` : 'Nothing submitted to the provider is waiting on a status.');
    },
  });

  const approve = useMutation({
    mutationFn: (row: AdminSenderIdRow) => approveSenderId(row.orgId, row.senderIdId),
    onSuccess: () => {
      toast.success('Approved.');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const edit = useMutation({
    mutationFn: ({ senderId, purpose }: { senderId: string; purpose: string }) =>
      editSenderId(editTarget!.orgId, editTarget!.senderIdId, { senderId, purpose }),
    onSuccess: () => {
      toast.success('Sender ID updated and resubmitted for review.');
      setEditTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const restore = useMutation({
    mutationFn: (row: AdminSenderIdRow) => restoreSenderId(row.orgId, row.senderIdId),
    onSuccess: () => {
      toast.success('Sender ID restored — the organization can send with it again.');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const permanentlyDelete = useMutation({
    mutationFn: () => permanentlyDeleteSenderId(permanentDeleteTarget!.orgId, permanentDeleteTarget!.senderIdId),
    onSuccess: () => {
      toast.success('Sender ID permanently deleted.');
      setPermanentDeleteTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const reassign = useMutation({
    mutationFn: (targetOrgId: string) => reassignSenderId(reassignTarget!.orgId, reassignTarget!.senderIdId, targetOrgId),
    onSuccess: () => {
      toast.success('Sender ID reassigned.');
      setReassignTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  function openEdit(row: AdminSenderIdRow) {
    setEditTarget({ orgId: row.orgId, senderIdId: row.senderIdId, senderId: row.senderId, purpose: row.purpose });
  }

  function renderActions(row: AdminSenderIdRow) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="icon-sm" variant="ghost" title="Actions">
              <MoreVertical className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          {row.status === 'pending_review' && (
            <>
              <DropdownMenuItem className="cursor-pointer" disabled={register.isPending} onClick={() => register.mutate(row)}>
                <Send className="h-3.5 w-3.5" /> Register
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                disabled={markRegistered.isPending}
                onClick={() => markRegistered.mutate(row)}
                title="Use if this sender ID was already registered with the SMS provider before this request"
              >
                <CircleCheck className="h-3.5 w-3.5" /> Already registered
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer" onClick={() => openEdit(row)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" className="cursor-pointer" onClick={() => setRejectTarget(row)}>
                <X className="h-3.5 w-3.5" /> Reject
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {row.status === 'processing' && (
            <>
              <DropdownMenuItem className="cursor-pointer" disabled={sync.isPending} onClick={() => sync.mutate(row)}>
                <RefreshCw className="h-3.5 w-3.5" /> Check provider status
              </DropdownMenuItem>
              {!isBmsRejected(row.bmsStatus) && (
                <DropdownMenuItem className="cursor-pointer" disabled={approve.isPending} onClick={() => approve.mutate(row)}>
                  <ShieldCheck className="h-3.5 w-3.5" /> Approve
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" className="cursor-pointer" onClick={() => setRejectTarget(row)}>
                <X className="h-3.5 w-3.5" /> Reject
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {row.status === 'rejected' && (
            <>
              <DropdownMenuItem className="cursor-pointer" onClick={() => openEdit(row)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {row.status === 'deleted' && (
            <>
              <DropdownMenuItem className="cursor-pointer" disabled={restore.isPending} onClick={() => restore.mutate(row)}>
                <RotateCcw className="h-3.5 w-3.5" /> Restore
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() =>
              setReassignTarget({ orgId: row.orgId, senderIdId: row.senderIdId, senderId: row.senderId, churchName: row.churchName })
            }
          >
            <ArrowRightLeft className="h-3.5 w-3.5" /> Reassign to another org
          </DropdownMenuItem>
          {/* Available regardless of status - an admin doesn't need the org to soft-delete
              it first (see api/controllers/adminSenderIdController.permanentlyDelete). */}
          <DropdownMenuItem variant="destructive" className="cursor-pointer" onClick={() => setPermanentDeleteTarget(row)}>
            <Trash2 className="h-3.5 w-3.5" /> Delete permanently
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="cursor-pointer" onClick={() => navigate(`/admin/organizations/${row.orgId}`)}>
            <ExternalLink className="h-3.5 w-3.5" /> View organization
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const rows = all.data ?? [];
  const pendingRows = rows.filter((r) => r.status === 'pending_review' || r.status === 'processing');
  const approvedRows = rows.filter((r) => r.status === 'approved');
  const rejectedRows = rows.filter((r) => r.status === 'rejected');
  const deletedRows = rows.filter((r) => r.status === 'deleted');

  const TABS: { key: ReviewTabKey; label: string; icon: LucideIcon; rows: AdminSenderIdRow[] }[] = [
    { key: 'pending', label: 'Pending', icon: Hourglass, rows: pendingRows },
    { key: 'approved', label: 'Approved', icon: BadgeCheck, rows: approvedRows },
    { key: 'rejected', label: 'Rejected', icon: XCircle, rows: rejectedRows },
    { key: 'deleted', label: 'Deleted', icon: Trash2, rows: deletedRows },
  ];

  function renderTable(tabKey: ReviewTabKey, allRows: AdminSenderIdRow[], emptyLabel: string, showReason: boolean) {
    // Clamped so acting on the last row of a page (it leaves the tab) can't strand the
    // view on a page that no longer exists.
    const page = Math.min(pages[tabKey] ?? 1, Math.max(1, Math.ceil(allRows.length / PAGE_SIZE)));
    const tabRows = allRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return (
      <div>
        <MobileList className="mb-7">
          {tabRows.map((row) => (
            <MobileListCard key={row.senderIdId}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <span className="font-semibold">{row.churchName || 'Untitled organization'}</span>
                {renderActions(row)}
              </div>
              <MobileListRow label="Sender ID" value={row.senderId} />
              <MobileListRow label="Purpose" value={row.purpose || '—'} />
              <MobileListRow label="Status" value={<Badge variant={senderIdStatusVariant[row.status]}>{senderIdStatusLabel[row.status]}</Badge>} />
              {showReason && <MobileListRow label="Reason" value={row.rejectionReason || '—'} />}
              {!showReason && <MobileListRow label="Provider status" value={row.bmsStatus || '—'} />}
              <MobileListRow label="Submitted" value={new Date(row.submittedAt).toLocaleDateString()} />
            </MobileListCard>
          ))}
        </MobileList>
        {tabRows.length === 0 && <MobileListEmpty>{emptyLabel}</MobileListEmpty>}

        <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary hover:bg-secondary">
                <TableHead>Church</TableHead>
                <TableHead>Sender ID</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>{showReason ? 'Reason' : 'Provider status'}</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="w-0">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tabRows.map((row) => (
                <TableRow key={row.senderIdId}>
                  <TableCell className="font-semibold">{row.churchName || 'Untitled organization'}</TableCell>
                  <TableCell>{row.senderId}</TableCell>
                  <TableCell className="max-w-[220px] truncate text-muted-foreground">{row.purpose}</TableCell>
                  <TableCell>
                    <Badge variant={senderIdStatusVariant[row.status]}>{senderIdStatusLabel[row.status]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-muted-foreground">
                    {showReason ? row.rejectionReason || '—' : row.bmsStatus || '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{new Date(row.submittedAt).toLocaleDateString()}</TableCell>
                  <TableCell>{renderActions(row)}</TableCell>
                </TableRow>
              ))}
              {tabRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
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
      <div className="mb-4 text-[24px] font-extrabold">Sender ID Review</div>

      <div className="mb-6 inline-flex rounded-lg border border-border bg-card p-1" role="group" aria-label="SMS provider">
        {(['bms', 'arkesel'] as ProviderTab[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={provider === p}
            onClick={() => setProvider(p)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-semibold transition-colors',
              provider === p ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {p === 'bms' ? 'BMS Africa' : 'Arkesel'}
          </button>
        ))}
      </div>

      {provider === 'arkesel' ? (
        <ArkeselSenderIdsView />
      ) : (
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ReviewTabKey)}>
        <div className="mb-6 overflow-x-auto border-b">
          <TabsList variant="line" className="group-data-[orientation=horizontal]/tabs:h-auto min-w-0 justify-start gap-6 p-0">
            {TABS.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key} className={cn('h-auto px-0 py-3', TRIGGER_CLASS)}>
                <tab.icon className="h-3.5 w-3.5" /> {tab.label} ({tab.rows.length})
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="pending">
          <div className="mb-4 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              disabled={refreshPending.isPending}
              onClick={() => refreshPending.mutate(pendingRows.filter((r) => r.status === 'processing'))}
              title="Re-check every sender ID submitted to the SMS provider that is waiting on a status"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshPending.isPending && 'animate-spin')} />
              {refreshPending.isPending ? 'Refreshing…' : 'Refresh statuses'}
            </Button>
          </div>
          {renderTable('pending', pendingRows, 'Nothing awaiting review.', false)}
        </TabsContent>
        <TabsContent value="approved">{renderTable('approved', approvedRows, 'No approved sender IDs yet.', false)}</TabsContent>
        <TabsContent value="rejected">{renderTable('rejected', rejectedRows, 'No rejected sender IDs.', true)}</TabsContent>
        <TabsContent value="deleted">{renderTable('deleted', deletedRows, 'No deleted sender IDs.', false)}</TabsContent>
      </Tabs>
      )}

      <EditSenderIdDialog
        target={editTarget}
        onOpenChange={(open) => !open && setEditTarget(null)}
        onConfirm={(senderId, purpose) => edit.mutate({ senderId, purpose })}
        isPending={edit.isPending}
      />
      <RejectSenderIdDialog
        target={rejectTarget}
        onOpenChange={(open) => !open && setRejectTarget(null)}
        onConfirm={(reason) => reject.mutate(reason)}
        isPending={reject.isPending}
      />
      <ReassignSenderIdDialog
        target={reassignTarget}
        onOpenChange={(open) => !open && setReassignTarget(null)}
        onConfirm={(targetOrgId) => reassign.mutate(targetOrgId)}
        isPending={reassign.isPending}
      />
      <DeleteSenderIdPermanentlyDialog
        target={permanentDeleteTarget}
        onOpenChange={(open) => !open && setPermanentDeleteTarget(null)}
        onConfirm={() => permanentlyDelete.mutate()}
        isPending={permanentlyDelete.isPending}
      />
    </div>
  );
}
