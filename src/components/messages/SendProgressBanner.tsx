import { useState } from 'react';
import { Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { MessageStats } from '@/api/messages';

// Shown atop a delivery report while a large send (over ~1,000 recipients) is still going
// out in the background. Progress is "recipients already handed to the SMS provider" out of
// the total; Cancel stops the rest, skips them and refunds their credits - anyone already
// sent stays sent, which the confirmation spells out with live numbers.
export function SendProgressBanner({
  stats,
  segments,
  cancelRequested,
  onCancel,
  cancelling = false,
  note,
}: {
  stats: MessageStats;
  segments: number;
  cancelRequested?: boolean;
  // Omit for a read-only view (the Admin Console watches a church's send but can't cancel it).
  onCancel?: () => void;
  cancelling?: boolean;
  note?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const queued = stats.queued ?? 0;
  const handled = Math.max(0, stats.total - queued);
  const pct = stats.total > 0 ? Math.min(100, Math.floor((handled / stats.total) * 100)) : 0;
  const stopping = cancelRequested || cancelling;
  const refund = queued * segments;

  return (
    <div className="mb-5 rounded-2xl border border-primary/25 bg-primary/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          {stopping ? 'Stopping…' : 'Sending in the background…'}
          <span className="font-normal text-muted-foreground">
            {handled.toLocaleString()} of {stats.total.toLocaleString()} ({pct}%)
          </span>
        </div>
        {onCancel && (
          <Button size="sm" variant="outline" disabled={stopping} onClick={() => setConfirming(true)}>
            <XCircle className="h-[15px] w-[15px]" /> {stopping ? 'Cancelling…' : 'Cancel send'}
          </Button>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-primary/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {note ?? 'You can leave this page - sending continues on our servers. The per-recipient list appears when it finishes.'}
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this send?</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              About {handled.toLocaleString()} recipients have already been sent this message and can't be recalled. The remaining {queued.toLocaleString()} will not be
              sent{refund > 0 ? ` and ${refund.toLocaleString()} credits will be refunded` : ''}.
            </p>
            <p>A batch that is already being sent (up to 100 recipients) may still go out before it stops.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep sending
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                onCancel?.();
              }}
            >
              Cancel send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
