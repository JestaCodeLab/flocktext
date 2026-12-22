import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SettingsCard } from '@/components/settings/SettingsCard';
import {
  fetchSmsProvider,
  updateSmsProvider,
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
          <Select
            // null (not undefined) keeps this controlled from the first render - Base UI
            // otherwise locks into uncontrolled mode and ignores the value once it loads.
            value={data?.active ?? null}
            items={Object.entries(SMS_PROVIDER_LABELS).map(([value, label]) => ({ value, label }))}
            disabled={!data || save.isPending} onValueChange={(v) => v !== data?.active && setPending(v as SmsProviderName)}>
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

        <div className="mt-4 text-sm text-muted-foreground">
          Sender IDs are approved per provider. Review and register them on the{' '}
          <Link to="/admin/sender-ids" className="font-semibold text-primary hover:underline">
            Sender IDs page
          </Link>
          .
        </div>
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
