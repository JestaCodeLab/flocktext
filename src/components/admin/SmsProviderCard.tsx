import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Send, RefreshCw } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SettingsCard } from '@/components/settings/SettingsCard';
import {
  fetchSmsProvider,
  updateSmsProvider,
  fetchArkeselSenderIds,
  registerAllArkeselSenderIds,
  syncArkeselSenderIds,
  type SmsProviderName,
} from '@/api/adminSmsProvider';
import { apiErrorMessage } from '@/api/client';

export const SMS_PROVIDER_LABELS: Record<SmsProviderName, string> = {
  bms: 'BMS Africa',
  arkesel: 'Arkesel',
};

export function SmsProviderCard() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-sms-provider'], queryFn: fetchSmsProvider });
  const [pending, setPending] = useState<SmsProviderName | null>(null);

  const save = useMutation({
    mutationFn: (provider: SmsProviderName) => updateSmsProvider(provider),
    onSuccess: (res) => {
      queryClient.setQueryData(['admin-sms-provider'], res);
      // Balance is per provider, so the balance card must re-read for the new one.
      queryClient.invalidateQueries({ queryKey: ['admin-bms-credit'] });
      toast.success(`Now sending through ${SMS_PROVIDER_LABELS[res.active]}.`);
      setPending(null);
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err));
      setPending(null);
    },
  });

  const arkeselConfigured = data?.providers.arkesel.configured ?? false;
  const senders = useQuery({ queryKey: ['admin-arkesel-sender-ids'], queryFn: fetchArkeselSenderIds, enabled: arkeselConfigured });

  const registerAll = useMutation({
    mutationFn: registerAllArkeselSenderIds,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-arkesel-sender-ids'] });
      if (res.failed.length) toast.error(`${res.submitted.length} submitted, ${res.failed.length} failed (${res.failed[0].senderId}: ${res.failed[0].error})`);
      else toast.success(`${res.submitted.length} sender ID${res.submitted.length === 1 ? '' : 's'} submitted to Arkesel (${res.skipped.length} already there).`);
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const sync = useMutation({
    mutationFn: syncArkeselSenderIds,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-arkesel-sender-ids'] });
      toast.success(`Checked ${res.checked} sender ID${res.checked === 1 ? '' : 's'} with Arkesel.`);
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const c = senders.data?.counts ?? {};

  return (
    <>
      <SettingsCard
        icon={Send}
        title="SMS provider"
        description="Which provider every outgoing message goes through. Applies to new sends within a few seconds."
        tint="blue"
      >
        <div className="space-y-1.5 sm:max-w-xs">
          <Label htmlFor="sms-provider">Active provider</Label>
          <Select value={data?.active} disabled={!data || save.isPending} onValueChange={(v) => v !== data?.active && setPending(v as SmsProviderName)}>
            <SelectTrigger id="sms-provider" className="w-full">
              <SelectValue placeholder="Loading…" />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(SMS_PROVIDER_LABELS) as SmsProviderName[]).map((p) => {
                const configured = data?.providers[p]?.configured ?? true;
                return (
                  <SelectItem key={p} value={p} disabled={!configured}>
                    {SMS_PROVIDER_LABELS[p]}
                    {!configured ? ' (API key not set)' : ''}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>

        {arkeselConfigured && (
          <div className="mt-5 space-y-3 border-t pt-4">
            <div>
              <div className="text-sm font-bold">Arkesel sender IDs</div>
              <div className="text-sm text-muted-foreground">
                Sender IDs are approved per provider. While Arkesel is active, a church's sender ID is used only once Arkesel approves it - until then its messages go out under the platform sender.
              </div>
            </div>
            {senders.data && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span><b>{c.approved ?? 0}</b> approved</span>
                <span><b>{c.pending ?? 0}</b> pending</span>
                <span><b>{(c.rejected ?? 0) + (c.block ?? 0)}</b> rejected</span>
                <span><b>{c.not_submitted ?? 0}</b> not submitted</span>
                <span className="text-muted-foreground">of {senders.data.total} approved on BMS</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={registerAll.isPending || !(c.not_submitted ?? 0)} onClick={() => registerAll.mutate()}>
                {registerAll.isPending ? 'Submitting…' : `Register ${c.not_submitted ?? 0} on Arkesel`}
              </Button>
              <Button size="sm" variant="outline" disabled={sync.isPending} onClick={() => sync.mutate()}>
                <RefreshCw className="h-4 w-4" /> {sync.isPending ? 'Checking…' : 'Refresh statuses'}
              </Button>
            </div>
          </div>
        )}
      </SettingsCard>

      <Dialog open={pending !== null} onOpenChange={(o) => !o && !save.isPending && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch to {pending ? SMS_PROVIDER_LABELS[pending] : ''}?</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>All new messages will send through {pending ? SMS_PROVIDER_LABELS[pending] : ''}. Messages already sent keep their delivery tracking with the provider that sent them.</p>
            <p>Sender IDs must be approved with the new provider, or sends using them will be rejected.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={save.isPending} onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button disabled={save.isPending} onClick={() => pending && save.mutate(pending)}>
              {save.isPending ? 'Switching…' : 'Switch provider'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
