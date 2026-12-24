import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { MessageDetailBody } from '@/components/messages/MessageDetailBody';
import { DeleteRecipientDialog } from '@/components/messages/DeleteRecipientDialog';
import { SendProgressBanner } from '@/components/messages/SendProgressBanner';
import {
  fetchMessageDetail,
  fetchMessageRecipientsPage,
  downloadMessageRecipientsCsv,
  resendFailedMessage,
  refreshMessageStatus,
  resendSkippedMessage,
  resendUndeliveredMessage,
  resendOneRecipient,
  deleteMessageRecipient,
  cancelSendingMessage,
} from '@/api/messages';
import { apiErrorMessage } from '@/api/client';
import { fetchWallet } from '@/api/wallet';
import { useAuthStore } from '@/store/authStore';
import { sendOutcomeText } from '@/lib/messageStatus';

export function MessageReportPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const updateOrganization = useAuthStore((s) => s.updateOrganization);

  const detail = useQuery({
    queryKey: ['message-recipients', id],
    queryFn: () => fetchMessageDetail(id!),
    enabled: !!id,
    // Keep polling while delivery is still resolving so the breakdown updates live.
    // 'submitted' (BMS-confirmed, still resolving) also counts as unresolved here,
    // same as 'pending' - see lib/messageStatus.ts.
    // A large send still going out ('sending') polls too, to drive the progress bar -
    // its response carries stats only, not the (huge, still-filling) recipient list.
    refetchInterval: (query) =>
      query.state.data?.status === 'sending' || (query.state.data?.stats.pending ?? 0) + (query.state.data?.stats.submitted ?? 0) > 0 ? 3000 : false,
  });

  // When a background send ends (finished or cancelled), refresh the history lists.
  const prevStatusRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const status = detail.data?.status;
    if (prevStatusRef.current === 'sending' && status && status !== 'sending') {
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      // A cancel refunds unsent credits (and rejected ones refund as they resolve), so the
      // header balance needs a fresh read rather than the figure from when the send started.
      fetchWallet()
        .then((w) => updateOrganization({ walletBalanceCredits: w.walletBalanceCredits }))
        .catch(() => {});
    }
    prevStatusRef.current = status;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.data?.status]);

  const cancelSend = useMutation({
    mutationFn: () => cancelSendingMessage(id!),
    onSuccess: (data) => {
      toast.success(data.stopped ? 'Send cancelled. Credits for unsent recipients were refunded.' : 'Cancelling — stopping after the current batch.');
      queryClient.invalidateQueries({ queryKey: ['message-recipients', id] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  // The flat Delivered/Failed lists only fetch on mount + manual refresh, so once this
  // message finishes resolving here, nudge them to pick it up on the next visit.
  const prevPendingRef = useRef<number | null>(null);
  useEffect(() => {
    const pending = detail.data ? detail.data.stats.pending + detail.data.stats.submitted : undefined;
    if (pending === undefined) return;
    if (prevPendingRef.current !== null && prevPendingRef.current > 0 && pending === 0) {
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    }
    prevPendingRef.current = pending;
  }, [detail.data?.stats.pending, detail.data?.stats.submitted, queryClient]);

  const refresh = useMutation({
    mutationFn: () => refreshMessageStatus(id!),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['message-recipients', id] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      toast.success(data.changed ? 'Delivery status updated.' : 'Already up to date - no new delivery reports yet.');
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const resend = useMutation({
    mutationFn: () => resendFailedMessage(id!),
    onSuccess: (data) => {
      toast.success(sendOutcomeText('Resent', data.stats));
      updateOrganization({ walletBalanceCredits: data.walletBalanceCredits });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const resendSkipped = useMutation({
    mutationFn: () => resendSkippedMessage(id!),
    onSuccess: (data) => {
      toast.success(sendOutcomeText('Resent', data.stats));
      updateOrganization({ walletBalanceCredits: data.walletBalanceCredits });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const resendUndelivered = useMutation({
    mutationFn: () => resendUndeliveredMessage(id!),
    onSuccess: (data) => {
      toast.success(sendOutcomeText('Resent', data.stats));
      updateOrganization({ walletBalanceCredits: data.walletBalanceCredits });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const resendOne = useMutation({
    mutationFn: (recipientId: string) => resendOneRecipient(id!, recipientId),
    onSuccess: (data) => {
      toast.success('Message sent to this contact.');
      updateOrganization({ walletBalanceCredits: data.walletBalanceCredits });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const deleteRecipient = useMutation({
    mutationFn: (recipientId: string) => deleteMessageRecipient(id!, recipientId),
    onSuccess: () => {
      toast.success('Contact removed.');
      queryClient.invalidateQueries({ queryKey: ['message-recipients', id] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });


  // The page only ever holds one page of rows, so the export is built server-side.
  const exportCsv = useMutation({
    mutationFn: () => downloadMessageRecipientsCsv(id!),
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  return (
    <div>
      <button
        type="button"
        onClick={() => navigate('/app/reports')}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Delivery Reports
      </button>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Send className="h-5 w-5" />
          </div>
          <div>
            <div className="mb-1 text-[20px] font-bold sm:text-[24px]">Delivery Details</div>
            <div className="text-sm text-muted-foreground">Per-recipient delivery breakdown for this send.</div>
          </div>
        </div>
      </div>

      {detail.isLoading && (
        <div className="space-y-2.5">
          <Skeleton className="h-[60px] rounded-xl" />
          <Skeleton className="h-[60px] rounded-xl" />
          <Skeleton className="h-[200px] rounded-xl" />
        </div>
      )}

      {detail.data?.status === 'sending' && (
        <SendProgressBanner
          stats={detail.data.stats}
          segments={detail.data.segments}
          cancelRequested={detail.data.cancelRequested}
          onCancel={() => cancelSend.mutate()}
          cancelling={cancelSend.isPending}
        />
      )}

      {detail.data && (
        <MessageDetailBody
          detail={detail.data}
          variant="page"
          onExportCsv={() => exportCsv.mutate()}
          onRefreshStatus={detail.data.status === 'sending' ? undefined : () => refresh.mutate()}
          refreshing={refresh.isPending}
          loadRecipients={(args) => fetchMessageRecipientsPage(id!, args)}
          // While the send is still going out, resend/remove would act on people it has already sent to
          // (the server refuses with a 409) - don't offer them until it finishes.
          onResend={detail.data.status === 'sending' ? undefined : () => resend.mutate()}
          resending={resend.isPending}
          onResendSkipped={detail.data.status === 'sending' ? undefined : () => resendSkipped.mutate()}
          resendingSkipped={resendSkipped.isPending}
          onResendUndelivered={detail.data.status === 'sending' ? undefined : () => resendUndelivered.mutate()}
          resendingUndelivered={resendUndelivered.isPending}
          onResendOne={detail.data.status === 'sending' ? undefined : (recipientId) => resendOne.mutate(recipientId)}
          resendingOneId={resendOne.isPending ? resendOne.variables : null}
          onRequestDeleteRecipient={detail.data.status === 'sending' ? undefined : (recipientId, recipientName) => setDeleteTarget({ id: recipientId, name: recipientName })}
          deletingRecipientId={deleteRecipient.isPending ? deleteRecipient.variables : null}
        />
      )}

      <DeleteRecipientDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        recipientName={deleteTarget?.name}
        isPending={deleteRecipient.isPending}
        onConfirm={() => deleteTarget && deleteRecipient.mutate(deleteTarget.id)}
      />
    </div>
  );
}
