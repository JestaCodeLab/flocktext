import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { analyzeSms, countSegments, isOverUnicodeLimit, plainifyText, UNICODE_MAX_CHARS } from '@/lib/smsSegments';

/** What a message will look like on the wire once the server has swapped smart quotes for plain ones. */
export function smsLengthIssue(text: string) {
  const sendText = plainifyText(text);
  const info = analyzeSms(sendText);
  const segments = countSegments(sendText);
  const plainSegments = countSegments(plainifyText(sendText));
  const extraSegments = info.encoding === 'unicode' ? Math.max(0, segments - plainSegments) : 0;
  const overLimit = isOverUnicodeLimit(sendText);
  return { info, segments, plainSegments, extraSegments, overLimit, hasIssue: overLimit || extraSegments > 0, sendLength: sendText.length };
}

/**
 * Pre-send prompt shown when special characters (emoji, accents, ...) raise the SMS cost or push
 * the message over the 402-character unicode limit. `recipients` (optional) turns the per-message
 * credit difference into a total. `onProceed` is only offered when the message is within the limit.
 */
export function SmsLengthDialog({
  open,
  onOpenChange,
  text,
  recipients,
  proceedLabel = 'Send as is',
  fixLabel = 'Fix characters & continue',
  onFix,
  onProceed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  text: string;
  recipients?: number;
  proceedLabel?: string;
  fixLabel?: string;
  onFix: (fixedText: string) => void;
  onProceed: () => void;
}) {
  const { info, segments, plainSegments, extraSegments, overLimit, sendLength } = smsLengthIssue(text);
  const n = recipients ?? 1;
  const unit = recipients === undefined ? 'credits' : 'credits in total';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{overLimit ? 'This message may fail to send' : 'Special characters raise your SMS cost'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>
            Your message contains special characters (such as emoji or accented letters). That switches the whole message to a
            format that fits only {info.perSingle} characters per SMS instead of 160.
          </p>
          {overLimit && (
            <p>
              It is <b className="text-foreground">{sendLength} characters</b>, and messages like this are limited to{' '}
              <b className="text-foreground">{UNICODE_MAX_CHARS} characters</b>, so it would be rejected.
            </p>
          )}
          {extraSegments > 0 && (
            <p>
              As written: <b className="text-foreground">{segments * n} {unit}</b> ({segments} segments). With plain characters:{' '}
              <b className="text-foreground">{plainSegments * n}</b> ({plainSegments} segments).
            </p>
          )}
          <p>We can swap look-alike characters for plain ones (for example ’ becomes ').</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Edit message
          </Button>
          {!overLimit && (
            <Button variant="outline" onClick={onProceed}>
              {proceedLabel}
            </Button>
          )}
          <Button onClick={() => onFix(plainifyText(text))}>{fixLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
