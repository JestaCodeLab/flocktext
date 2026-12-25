import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MoreVertical,
  RefreshCw,
  RotateCcw,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  CreditCard,
  TrendingUp,
  CalendarClock,
  Repeat,
  Trash2,
  MessageSquare,
  Users,
  Tag,
  TriangleAlert,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DateRangeFilter } from '@/components/filters/DateRangeFilter';
import { MessageDetailBody, MiniStatCard, downloadCsv, providerBadge, sourceBadge } from '@/components/messages/MessageDetailBody';
import { StatusInfoButton } from '@/components/messages/StatusInfoButton';
import { ResendPendingDialog } from '@/components/admin/ResendPendingDialog';
import { ResendFailedDialog } from '@/components/admin/ResendFailedDialog';
import { DeleteMessageDialog } from '@/components/admin/DeleteMessageDialog';
import { MobileList, MobileListCard, MobileListEmpty, MobileListRow } from '@/components/admin/MobileRecordList';
import {
  fetchAdminOrgMessagesSummary,
  fetchAdminOrgMessagesChart,
  fetchAdminOrgMessages,
  fetchAdminOrgScheduledMessages,
  fetchAdminOrgMessageRecipients,
  fetchAdminOrgMessagesExport,
  resendFailedMessage,
  resendPendingMessage,
  resendSkippedMessage,
  refreshAdminOrgMessageStatus,
  deleteAdminOrgMessage,
  type AdminOrgMessageStatus,
  type AdminOrgMessageSummary,
} from '@/api/adminOrgMessages';
import type { ScheduledMessage } from '@/api/messages';
import { fetchAdminOrganizationDetail } from '@/api/adminOrganizations';
import { apiErrorMessage } from '@/api/client';
import type { DateRangeParams } from '@/lib/dateRange';
import { cn } from '@/lib/utils';
import { STATUS_META, deliveredFraction, sendOutcomeText } from '@/lib/messageStatus';

const PAGE_SIZE = 20;

// Any confirmed success wins first - stats.delivered > 0 or stats.submitted > 0 means
// "Delivered"/"Submitted", full stop, regardless of how many other recipients failed,
// were rejected, or were skipped (see adminOrgMessagesController.applyStatusFilter's
// matching comment for the full reasoning). Failing that, "Pending" means nothing has
// succeeded yet but nothing's definitively failed either. Only once neither applies
// does a bad outcome (Failed/Rejected/Skipped) win.
function messageStatusBadge(stats: AdminOrgMessageSummary['stats'], status?: 'sent' | 'sending') {
  // A large send still going out in the background - listed under Pending, numbers not final.
  if (status === 'sending') {
    const pct = stats.total > 0 ? Math.floor(((stats.total - (stats.queued ?? 0)) / stats.total) * 100) : 0;
    return { variant: 'outline' as const, label: `Sending… ${pct}%`, className: 'border-primary/30 bg-primary/10 text-primary' };
  }
  if (stats.delivered > 0) return { variant: 'success' as const, label: 'Delivered', className: '' };
  if (stats.submitted > 0) {
    return { variant: STATUS_META.submitted.badgeVariant, label: STATUS_META.submitted.label, className: STATUS_META.submitted.tintClassName ?? '' };
  }
  if (stats.pending > 0) return { variant: 'secondary' as const, label: 'Pending', className: '' };
  if (stats.failed > 0) return { variant: 'destructive' as const, label: `Failed (${stats.failed})`, className: '' };
  if (stats.rejected > 0) return { variant: 'outline' as const, label: `Rejected (${stats.rejected})`, className: 'border-warning/30 bg-warning/10 text-warning' };
  if (stats.skipped > 0) {
    return { variant: STATUS_META.skipped.badgeVariant, label: `Skipped (${stats.skipped})`, className: STATUS_META.skipped.tintClassName ?? '' };
  }
  return { variant: 'success' as const, label: 'Delivered', className: '' };
}

// Flags a message where at least one recipient was rejected because the whole provider
// call never went through (a platform-side outage/low-balance issue - see
// services/messageSender.js's dispatch()), not an ordinary bad-number rejection.
// Surfaces the exact thing the "SMS provider unavailable" ops alert already told an
// admin to go check on, right on the row they need to resend once BMS is topped up.
function ProviderFailureBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-medium text-warning"
      title={`${count} recipient${count === 1 ? '' : 's'} never reached the SMS provider - open the message to see the provider's error under each recipient's reason, then resend.`}
    >
      <TriangleAlert className="h-3 w-3 shrink-0" /> Provider failure
    </span>
  );
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Mirrors ReportsPage's version on the org self-service side (same fields, same
// wording) - kept local since that file doesn't export it.
function scheduledRecurringSummary(m: ScheduledMessage) {
  if (m.recurringFreq === 'daily') return `Daily at ${m.recurringTime}`;
  if (m.recurringFreq === 'weekly') return `Weekly on ${WEEKDAYS[m.recurringDayOfWeek ?? 0]} at ${m.recurringTime}`;
  return `Monthly on the ${ordinal(m.recurringDayOfMonth ?? 1)} at ${m.recurringTime}`;
}

function scheduledRecipientSummary(m: ScheduledMessage) {
  if (m.recipientType === 'single') return m.recipientName ? `${m.recipientName} (${m.phone})` : m.phone || '—';
  if (m.recipientType === 'all') return 'All contacts';
  if (m.recipientType === 'selection') return `${m.contactCount} selected contact${m.contactCount === 1 ? '' : 's'}`;
  if (m.recipientType === 'list') return `${m.contactCount} recipient${m.contactCount === 1 ? '' : 's'}`;
  return m.groups.map((g) => g.name).join(', ') || '—';
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-semibold text-popover-foreground">{label}</div>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-1.5 text-muted-foreground">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          {entry.name}: <span className="font-semibold text-popover-foreground">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

// Long ranges roll up into weekly chart buckets (see adminOrgMessagesController.chart) -
// skip enough X-axis ticks that labels stay readable instead of overlapping.
function xAxisInterval(bucketCount: number) {
  return bucketCount <= 10 ? 0 : Math.ceil(bucketCount / 8) - 1;
}

function PaginationControls({ page, total, onPageChange }: { page: number; total: number; onPageChange: (page: number) => void }) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (totalPages <= 1) return null;

  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="mt-3 flex items-center justify-between">
      <div className="text-xs text-muted-foreground">
        Showing {start}–{end} of {total}
      </div>
      <div className="flex items-center gap-1.5">
        <Button size="icon-sm" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <div className="px-1 text-xs font-semibold text-muted-foreground">
          Page {page} of {totalPages}
        </div>
        <Button size="icon-sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function MessagesTable({
  rows,
  onView,
  onResendPending,
  resendingId,
  onResendFailed,
  resendingFailedId,
  onRefresh,
  refreshingId,
  onDelete,
  deletingId,
}: {
  rows: AdminOrgMessageSummary[];
  onView: (row: AdminOrgMessageSummary) => void;
  onResendPending?: (id: string) => void;
  resendingId?: string | null;
  // Separate from onResendPending above - only ever passed on the Failed tab (a
  // message shown there has failed/rejected recipients, not pending ones), and only
  // rendered for rows that have rejected recipients: resend-failed covers rejected
  // only (failed = BMS "Not Delivered" was already billed), so a purely-failed row
  // has nothing for it to send.
  onResendFailed?: (id: string) => void;
  resendingFailedId?: string | null;
  // Re-checks the provider's delivery report for one message, without opening it.
  onRefresh?: (id: string) => void;
  refreshingId?: string | null;
  onDelete: (id: string) => void;
  deletingId?: string | null;
}) {
  function renderActions(m: AdminOrgMessageSummary) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="icon-sm" variant="ghost" title="Actions">
              <MoreVertical className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-42">
          <DropdownMenuItem className="cursor-pointer" onClick={() => onView(m)}>
            <Eye className="h-3 w-3" /> View details
          </DropdownMenuItem>
          {onRefresh && m.status !== 'sending' && m.stats.pending + m.stats.submitted > 0 && (
            <DropdownMenuItem className="cursor-pointer" disabled={refreshingId === m.id} onClick={() => onRefresh(m.id)}>
              <RefreshCw className="h-3 w-3" /> Refresh status
            </DropdownMenuItem>
          )}
          {onResendPending && m.status !== 'sending' && (
            <DropdownMenuItem className="cursor-pointer" disabled={resendingId === m.id} onClick={() => onResendPending(m.id)}>
              <RotateCcw className="h-3 w-3" /> Resend
            </DropdownMenuItem>
          )}
          {onResendFailed && m.stats.rejected > 0 && m.status !== 'sending' && (
            <DropdownMenuItem className="cursor-pointer" disabled={resendingFailedId === m.id} onClick={() => onResendFailed(m.id)}>
              <RotateCcw className="h-3 w-3" /> Resend
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            className="cursor-pointer text-destructive focus:text-destructive"
            disabled={deletingId === m.id || m.status === 'sending'}
            title={m.status === 'sending' ? 'Available once the send finishes' : undefined}
            onClick={() => onDelete(m.id)}
          >
            <Trash2 className="h-3 w-3" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <MobileList>
        {rows.map((m) => {
          const status = messageStatusBadge(m.stats, m.status);
          return (
            <MobileListCard key={m.id}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0 text-xs text-muted-foreground">
                  {new Date(m.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                </div>
                {renderActions(m)}
              </div>
              <MobileListRow label="Message" value={m.preview} />
              <MobileListRow label="Recipients" value={m.recipients} />
              <MobileListRow label="Total" value={m.stats.total} />
              <MobileListRow label="Sender ID" value={m.senderId} />
              <MobileListRow
                label="Source"
                value={<Badge variant={sourceBadge(m.source).variant}>{sourceBadge(m.source).label}</Badge>}
              />
              <MobileListRow
                label="Status"
                value={
                  <div className="flex flex-col items-end gap-0.5">
                    <Badge variant={status.variant} className={status.className}>{status.label}</Badge>
                    <span className="text-[10px] text-muted-foreground">{deliveredFraction(m.stats)}</span>
                    <ProviderFailureBadge count={m.providerUnavailableCount} />
                  </div>
                }
              />
            </MobileListCard>
          );
        })}
      </MobileList>
      {rows.length === 0 && <MobileListEmpty>No messages here.</MobileListEmpty>}

      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary hover:bg-secondary">
              <TableHead>Date</TableHead>
              <TableHead>Message</TableHead>
              <TableHead>Recipients</TableHead>
              <TableHead className="text-center">Total</TableHead>
              <TableHead>Sender ID</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-0">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => {
              const status = messageStatusBadge(m.stats, m.status);
              return (
                <TableRow key={m.id}>
                  <TableCell>
                    <div className="font-medium text-foreground">
                      {new Date(m.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(m.date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[260px] truncate text-muted-foreground">{m.preview}</TableCell>
                  <TableCell className="max-w-[180px] truncate text-muted-foreground">{m.recipients}</TableCell>
                  <TableCell className="text-center text-muted-foreground">{m.stats.total}</TableCell>
                  <TableCell className="text-muted-foreground">{m.senderId}</TableCell>
                  <TableCell>
                    <Badge variant={sourceBadge(m.source).variant}>{sourceBadge(m.source).label}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={status.variant} className={status.className}>{status.label}</Badge>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {deliveredFraction(m.stats)}
                    </div>
                    <div className="mt-0.5">
                      <ProviderFailureBadge count={m.providerUnavailableCount} />
                    </div>
                  </TableCell>
                  <TableCell>{renderActions(m)}</TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Send className="h-5 w-5 text-muted-foreground" />
                    No messages here.
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

// Read-only - unlike ReportsPage's own ScheduledTable (which lets an org cancel
// its own send), there's no cancel action here since a superadmin acting on
// another organization's not-yet-sent message is a bigger call than just
// surfacing it for visibility, which is all this tab is for.
function ScheduledMessagesTable({ rows, onView }: { rows: ScheduledMessage[]; onView: (row: ScheduledMessage) => void }) {
  return (
    <>
      <MobileList>
        {rows.map((m) => (
          <MobileListCard key={m.id} onClick={() => onView(m)}>
            <div className="mb-2 flex items-start justify-between gap-2">
              <div className="min-w-0 text-xs text-muted-foreground">
                {new Date(m.scheduleDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
              <Badge variant="secondary" className="gap-1">
                {m.sendMode === 'recurring' ? <Repeat className="h-3 w-3" /> : <CalendarClock className="h-3 w-3" />}
                {m.sendMode === 'recurring' ? 'Recurring' : 'Scheduled'}
              </Badge>
            </div>
            <MobileListRow label="Message" value={m.body} />
            <MobileListRow label="Recipients" value={scheduledRecipientSummary(m)} />
            <MobileListRow label="Sender ID" value={m.senderId} />
          </MobileListCard>
        ))}
      </MobileList>
      {rows.length === 0 && <MobileListEmpty>No scheduled or recurring sends here.</MobileListEmpty>}

      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary hover:bg-secondary">
              <TableHead>Next send</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Recipients</TableHead>
              <TableHead>Message</TableHead>
              <TableHead>Sender ID</TableHead>
              <TableHead className="w-0">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="font-medium text-foreground">
                    {new Date(m.scheduleDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(m.scheduleDate).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="gap-1">
                    {m.sendMode === 'recurring' ? <Repeat className="h-3 w-3" /> : <CalendarClock className="h-3 w-3" />}
                    {m.sendMode === 'recurring' ? 'Recurring' : 'Scheduled'}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-[180px] truncate text-muted-foreground">{scheduledRecipientSummary(m)}</TableCell>
                <TableCell className="max-w-[260px] truncate text-muted-foreground">{m.body}</TableCell>
                <TableCell className="text-muted-foreground">{m.senderId}</TableCell>
                <TableCell>
                  <Button size="icon-sm" variant="ghost" title="View details" onClick={() => onView(m)}>
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <CalendarClock className="h-5 w-5 text-muted-foreground" />
                    No scheduled or recurring sends here.
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

export function AdminOrgDeliveryReportPage() {
  const { id } = useParams<{ id: string }>();
  const orgId = id!;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [range, setRange] = useState<DateRangeParams>({ preset: 'this_month' });
  // Independent of `range` - the sent-message tabs filter on createdAt (a past
  // event, so "this month" sensibly means "this month so far"), but scheduled
  // sends filter on scheduleDate, which is inherently forward-looking. Reusing
  // `range`'s this-month-so-far default here hid anything scheduled later in
  // the month or beyond, so this defaults to all_time instead.
  const [scheduledRange, setScheduledRange] = useState<DateRangeParams>({ preset: 'all_time' });
  const [activeTab, setActiveTab] = useState<AdminOrgMessageStatus | 'scheduled'>('scheduled');
  const [scheduledPage, setScheduledPage] = useState(1);
  const [deliveredPage, setDeliveredPage] = useState(1);
  const [pendingPage, setPendingPage] = useState(1);
  const [failedPage, setFailedPage] = useState(1);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [viewingScheduled, setViewingScheduled] = useState<ScheduledMessage | null>(null);
  const [resendConfirmId, setResendConfirmId] = useState<string | null>(null);
  const [resendFailedConfirmId, setResendFailedConfirmId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // A new filter changes the result set, so a page number from the old one may no
  // longer exist - snap every tab back to page 1 whenever its range changes.
  useEffect(() => {
    setScheduledPage(1);
  }, [scheduledRange]);

  useEffect(() => {
    setDeliveredPage(1);
    setPendingPage(1);
    setFailedPage(1);
  }, [range]);

  const org = useQuery({
    queryKey: ['admin-org-detail', orgId],
    queryFn: () => fetchAdminOrganizationDetail(orgId),
    enabled: !!orgId,
  });
  const summary = useQuery({
    queryKey: ['admin-org-messages-summary', orgId, range],
    queryFn: () => fetchAdminOrgMessagesSummary(orgId, range),
  });
  const chart = useQuery({
    queryKey: ['admin-org-messages-chart', orgId, range],
    queryFn: () => fetchAdminOrgMessagesChart(orgId, range),
  });

  const scheduled = useQuery({
    queryKey: ['admin-org-scheduled-messages', orgId, scheduledRange, scheduledPage],
    queryFn: () => fetchAdminOrgScheduledMessages(orgId, scheduledRange, { page: scheduledPage, pageSize: PAGE_SIZE }),
  });
  const delivered = useQuery({
    queryKey: ['admin-org-messages', orgId, 'delivered', range, deliveredPage],
    queryFn: () => fetchAdminOrgMessages(orgId, 'delivered', range, { page: deliveredPage, pageSize: PAGE_SIZE }),
    // Keep the "Sending… n%" badge live while a large send is going out.
    refetchInterval: (query) => (query.state.data?.rows.some((r) => r.status === 'sending') ? 5000 : false),
  });
  const pending = useQuery({
    queryKey: ['admin-org-messages', orgId, 'pending', range, pendingPage],
    queryFn: () => fetchAdminOrgMessages(orgId, 'pending', range, { page: pendingPage, pageSize: PAGE_SIZE }),
    // Keep the "Sending… n%" badge live while a large send is going out.
    refetchInterval: (query) => (query.state.data?.rows.some((r) => r.status === 'sending') ? 5000 : false),
  });
  const failed = useQuery({
    queryKey: ['admin-org-messages', orgId, 'failed', range, failedPage],
    queryFn: () => fetchAdminOrgMessages(orgId, 'failed', range, { page: failedPage, pageSize: PAGE_SIZE }),
    // Keep the "Sending… n%" badge live while a large send is going out.
    refetchInterval: (query) => (query.state.data?.rows.some((r) => r.status === 'sending') ? 5000 : false),
  });

  const detail = useQuery({
    queryKey: ['admin-org-message-recipients', orgId, viewingId],
    queryFn: () => fetchAdminOrgMessageRecipients(orgId, viewingId!),
    enabled: !!viewingId,
  });

  // A single-recipient send opens the compact modal below; anything more goes to the
  // full delivery detail page - same split as ReportsPage.handleView on the org
  // self-service side.
  function handleView(row: AdminOrgMessageSummary) {
    if (row.stats.total <= 1) {
      setViewingId(row.id);
    } else {
      navigate(`/admin/organizations/${orgId}/delivery-report/${row.id}`);
    }
  }

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['admin-org-messages', orgId] });
    queryClient.invalidateQueries({ queryKey: ['admin-org-messages-summary', orgId] });
    queryClient.invalidateQueries({ queryKey: ['admin-org-messages-chart', orgId] });
  }

  const resend = useMutation({
    mutationFn: (messageId: string) => resendPendingMessage(orgId, messageId),
    onSuccess: (data) => {
      toast.success(sendOutcomeText('Resent', data.stats));
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const refreshStatus = useMutation({
    mutationFn: (messageId: string) => refreshAdminOrgMessageStatus(orgId, messageId),
    onSuccess: (data) => {
      toast.success(data.changed ? 'Delivery status updated.' : 'Already up to date - no new delivery reports yet.');
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const resendFailed = useMutation({
    mutationFn: (messageId: string) => resendFailedMessage(orgId, messageId),
    onSuccess: (data) => {
      toast.success(sendOutcomeText('Resent', data.stats));
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  // No confirm dialog - matches the org self-service detail page's own "Resend to N
  // skipped" button (embedded in MessageDetailBody's Skipped tab), unlike the list
  // row's resend actions above which do confirm first.
  const resendSkipped = useMutation({
    mutationFn: (messageId: string) => resendSkippedMessage(orgId, messageId),
    onSuccess: (data) => {
      toast.success(sendOutcomeText('Resent', data.stats));
      invalidateAll();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMsg = useMutation({
    mutationFn: (messageId: string) => deleteAdminOrgMessage(orgId, messageId),
    onSuccess: () => {
      toast.success('Message deleted and credits refunded.');
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ['admin-org-detail', orgId] });
      setDeleteConfirmId(null);
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  function exportRecipientsCsv() {
    if (!detail.data) return;
    const rows = [
      ['Name', 'Phone', 'Status', 'Reason', 'Delivered at', 'Provider'],
      ...detail.data.recipients.map((r) => [
        r.name,
        r.phone,
        r.status,
        r.reason,
        r.deliveredAt ? new Date(r.deliveredAt).toLocaleString() : '',
        providerBadge(r.provider).label,
      ]),
    ];
    downloadCsv(`org-${orgId}-message-${viewingId}-recipients.csv`, rows);
  }

  async function exportFiltered() {
    // Scheduled sends have no delivered/failed/pending/rejected breakdown to
    // export - the button is hidden for this tab (see the Export Button below).
    if (activeTab === 'scheduled') return;
    setIsExporting(true);
    try {
      const data = await fetchAdminOrgMessagesExport(orgId, activeTab, range);
      const rows = [
        ['Date', 'Message', 'Recipients', 'Sender ID', 'Source', 'Total', 'Delivered', 'Rejected', 'Failed', 'Pending', 'Credit cost'],
        ...data.rows.map((r) => [
          new Date(r.date).toLocaleString(),
          r.body,
          r.recipients,
          r.senderId,
          sourceBadge(r.source).label,
          String(r.total),
          String(r.delivered),
          String(r.rejected),
          String(r.failed),
          String(r.pending),
          String(r.creditCost),
        ]),
      ];
      downloadCsv(`org-${orgId}-${activeTab}-messages.csv`, rows);
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setIsExporting(false);
    }
  }

  const isFetching =
    scheduled.isFetching ||
    delivered.isFetching ||
    pending.isFetching ||
    failed.isFetching ||
    summary.isFetching ||
    chart.isFetching;
  const buckets = chart.data?.buckets ?? [];
  const detailStatus = detail.data ? messageStatusBadge(detail.data.stats) : null;

  return (
    <div>
      <Link
        to={`/admin/organizations/${orgId}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to {org.data?.churchName || 'organization'}
      </Link>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[24px] font-extrabold">Delivery Report</div>
          <div className="mt-0.5 text-sm text-muted-foreground">
            {org.data?.churchName ?? 'Organization'} — messages sent to its own contacts.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusInfoButton />
          <Button
            size="sm"
            variant="outline"
            disabled={isFetching}
            onClick={() => {
              summary.refetch();
              chart.refetch();
              scheduled.refetch();
              delivered.refetch();
              pending.refetch();
              failed.refetch();
            }}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            Refresh
          </Button>
          {/* Scheduled sends filter on scheduleDate (forward-looking, defaults to
              all_time) instead of the createdAt-based `range` every other tab
              uses - swap which state this filter controls based on the active tab. */}
          {activeTab === 'scheduled' ? (
            <DateRangeFilter range={scheduledRange} onChange={setScheduledRange} includeAllTime size="sm" />
          ) : (
            <DateRangeFilter range={range} onChange={setRange} size="sm" />
          )}
        </div>
      </div>

      {summary.isLoading ? (
        <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-[68px] rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          <MiniStatCard icon={CalendarClock} label="Scheduled" value={summary.data?.scheduledCount ?? 0} tint="blue" />
          <MiniStatCard icon={Send} label="Sent" value={summary.data?.messagesSent ?? 0} tint="muted" />
          <MiniStatCard icon={CheckCircle2} label="Delivered" value={summary.data?.delivered ?? 0} tint="success" />
          <MiniStatCard icon={XCircle} label="Failed" value={summary.data?.failed ?? 0} tint="destructive" />
          <MiniStatCard icon={Clock} label="Submitted" value={summary.data?.submitted ?? 0} tint="blue" />
          <MiniStatCard icon={TrendingUp} label="Delivery Rate" value={`${summary.data?.deliveryRate ?? 0}%`} tint="primary" />
          <MiniStatCard icon={CreditCard} label="Credits Used" value={(summary.data?.creditsUsed ?? 0).toLocaleString()} tint="muted" />
        </div>
      )}

      <div className="mb-6 rounded-xl border border-border bg-card p-4">
        <div className="mb-4 text-[13px] font-bold text-foreground/80">Delivery over time</div>
        {chart.isLoading ? (
          <Skeleton className="h-[240px] w-full rounded-lg" />
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={buckets} barGap={4}>
              <CartesianGrid vertical={false} stroke="var(--color-border)" />
              <XAxis
                dataKey="label"
                interval={xAxisInterval(buckets.length)}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }}
              />
              <YAxis tickLine={false} axisLine={false} width={28} tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12 }} allowDecimals={false} />
              <Tooltip cursor={{ fill: 'var(--color-muted)' }} content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
              <Bar dataKey="sent" name="Sent" fill="var(--color-chart-3)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="delivered" name="Delivered" fill="var(--color-success)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="failed" name="Failed" fill="var(--color-destructive)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="no-scrollbar flex w-full max-w-full overflow-x-auto rounded-lg border border-border p-0.5 sm:w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={cn(
              'shrink-0 rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors',
              activeTab === 'pending' ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Pending ({pending.data?.total ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('delivered')}
            className={cn(
              'shrink-0 rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors',
              activeTab === 'delivered' ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Delivered ({delivered.data?.total ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scheduled')}
            className={cn(
              'shrink-0 rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors',
              activeTab === 'scheduled' ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Scheduled ({scheduled.data?.total ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('failed')}
            className={cn(
              'shrink-0 rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors',
              activeTab === 'failed' ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Failed ({failed.data?.total ?? 0})
          </button>
        </div>

        {activeTab !== 'scheduled' && (
          <Button size="sm" variant="outline" disabled={isExporting} onClick={exportFiltered}>
            <Download className="h-3.5 w-3.5" /> {isExporting ? 'Exporting…' : 'Export'}
          </Button>
        )}
      </div>

      {activeTab === 'scheduled' &&
        (scheduled.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[52px] rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <ScheduledMessagesTable rows={scheduled.data?.rows ?? []} onView={setViewingScheduled} />
            <PaginationControls page={scheduledPage} total={scheduled.data?.total ?? 0} onPageChange={setScheduledPage} />
          </>
        ))}

      {activeTab === 'delivered' &&
        (delivered.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[52px] rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <MessagesTable
              rows={delivered.data?.rows ?? []}
              onView={handleView}
              onRefresh={(messageId) => refreshStatus.mutate(messageId)}
              refreshingId={refreshStatus.isPending ? (refreshStatus.variables ?? null) : null}
              onDelete={(messageId) => setDeleteConfirmId(messageId)}
              deletingId={deleteMsg.isPending ? (deleteMsg.variables ?? null) : null}
            />
            <PaginationControls page={deliveredPage} total={delivered.data?.total ?? 0} onPageChange={setDeliveredPage} />
          </>
        ))}

      {activeTab === 'pending' &&
        (pending.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[52px] rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <MessagesTable
              rows={pending.data?.rows ?? []}
              onView={handleView}
              onResendPending={(messageId) => setResendConfirmId(messageId)}
              resendingId={resend.isPending ? (resend.variables ?? null) : null}
              onRefresh={(messageId) => refreshStatus.mutate(messageId)}
              refreshingId={refreshStatus.isPending ? (refreshStatus.variables ?? null) : null}
              onDelete={(messageId) => setDeleteConfirmId(messageId)}
              deletingId={deleteMsg.isPending ? (deleteMsg.variables ?? null) : null}
            />
            <PaginationControls page={pendingPage} total={pending.data?.total ?? 0} onPageChange={setPendingPage} />
          </>
        ))}

      {activeTab === 'failed' &&
        (failed.isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[52px] rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <MessagesTable
              rows={failed.data?.rows ?? []}
              onView={handleView}
              onResendFailed={(messageId) => setResendFailedConfirmId(messageId)}
              resendingFailedId={resendFailed.isPending ? (resendFailed.variables ?? null) : null}
              onDelete={(messageId) => setDeleteConfirmId(messageId)}
              deletingId={deleteMsg.isPending ? (deleteMsg.variables ?? null) : null}
            />
            <PaginationControls page={failedPage} total={failed.data?.total ?? 0} onPageChange={setFailedPage} />
          </>
        ))}

      <Dialog open={!!viewingId} onOpenChange={(open) => !open && setViewingId(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Delivery details</DialogTitle>
          </DialogHeader>
          {detail.isLoading && (
            <div className="space-y-2.5">
              <Skeleton className="h-[60px] rounded-xl" />
              <Skeleton className="h-[100px] rounded-xl" />
            </div>
          )}
          {detail.data && (
            <>
              {/* MessageDetailBody's own resend button is failed-recipient-only (hidden
                  whenever failedCount is 0), and its Skipped tab (with its own "Resend to
                  N skipped" button) is page-variant only - this compact modal stays on the
                  default 'modal' variant, so a still-pending or skipped message's resend
                  action lives here instead, outside that shared component. */}
              {detailStatus?.label === 'Pending' && (
                <div className="mb-4 flex justify-end">
                  <Button size="sm" disabled={resend.isPending} onClick={() => resend.mutate(viewingId!)}>
                    <RotateCcw className="h-3.5 w-3.5" /> {resend.isPending ? 'Resending…' : 'Resend to pending recipients'}
                  </Button>
                </div>
              )}
              {detail.data.stats.skipped > 0 && (
                <div className="mb-4 flex justify-end">
                  <Button size="sm" disabled={resendSkipped.isPending} onClick={() => resendSkipped.mutate(viewingId!)}>
                    <RotateCcw className="h-3.5 w-3.5" />{' '}
                    {resendSkipped.isPending ? 'Resending…' : `Resend to ${detail.data.stats.skipped} skipped`}
                  </Button>
                </div>
              )}
              <MessageDetailBody
                detail={detail.data}
                onExportCsv={exportRecipientsCsv}
                onResend={() => resendFailed.mutate(viewingId!)}
                resending={resendFailed.isPending && resendFailed.variables === viewingId}
                showProvider
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      <ResendPendingDialog
        open={!!resendConfirmId}
        onOpenChange={(open) => !open && setResendConfirmId(null)}
        isPending={resend.isPending}
        onConfirm={() => resend.mutate(resendConfirmId!, { onSuccess: () => setResendConfirmId(null) })}
      />

      <ResendFailedDialog
        open={!!resendFailedConfirmId}
        onOpenChange={(open) => !open && setResendFailedConfirmId(null)}
        isPending={resendFailed.isPending}
        onConfirm={() => resendFailed.mutate(resendFailedConfirmId!, { onSuccess: () => setResendFailedConfirmId(null) })}
      />

      <DeleteMessageDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        isPending={deleteMsg.isPending}
        onConfirm={() => deleteMsg.mutate(deleteConfirmId!)}
      />

      <Dialog open={!!viewingScheduled} onOpenChange={(open) => !open && setViewingScheduled(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl">
                  {viewingScheduled?.sendMode === 'recurring' ? 'Recurring send' : 'Scheduled send'}
                </DialogTitle>
                <div className="mt-0.5 text-sm text-muted-foreground">
                  {viewingScheduled?.sendMode === 'recurring'
                    ? 'This message repeats automatically on its own schedule.'
                    : 'This message is scheduled to be sent at a later time.'}
                </div>
              </div>
            </div>
          </DialogHeader>
          {viewingScheduled && (
            <div className="space-y-4">
              <div className="rounded-xl bg-secondary p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-primary">
                  <MessageSquare className="h-4 w-4" /> Message
                </div>
                <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">{viewingScheduled.body}</div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="flex flex-1 items-start gap-2.5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">
                      {viewingScheduled.sendMode === 'recurring' ? 'Next run' : 'Send time'}
                    </div>
                    <div className="text-[15px] font-semibold text-foreground">
                      {viewingScheduled.sendMode === 'recurring'
                        ? scheduledRecurringSummary(viewingScheduled)
                        : new Date(viewingScheduled.scheduleDate).toLocaleString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 items-start gap-2.5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Users className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Recipients</div>
                    <div className="text-[15px] font-semibold text-foreground">{scheduledRecipientSummary(viewingScheduled)}</div>
                  </div>
                </div>
                <div className="flex flex-1 items-start gap-2.5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Tag className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Sender ID</div>
                    <div className="text-[15px] font-semibold text-foreground">{viewingScheduled.senderId}</div>
                  </div>
                </div>
              </div>

              <div className="text-xs text-muted-foreground">
                Not yet sent — no delivery data exists until this fires on its scheduled date.
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
