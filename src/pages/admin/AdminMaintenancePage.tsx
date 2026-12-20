import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Wrench } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { SettingsCard } from '@/components/settings/SettingsCard';
import { fetchAdminMaintenance, updateAdminMaintenance, type UpdateMaintenancePayload } from '@/api/maintenance';
import { apiErrorMessage } from '@/api/client';
import { formatCountdown, useTargetCountdown } from '@/hooks/useTargetCountdown';

// <input type="datetime-local"> works in local time with no zone; convert both ways.
function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

export function AdminMaintenancePage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-maintenance'], queryFn: fetchAdminMaintenance, refetchInterval: 15_000 });

  const [message, setMessage] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');

  useEffect(() => {
    if (!data) return;
    setMessage(data.enabled ? data.message : '');
    setStartsAt(toLocalInput(data.startsAt));
    setEndsAt(toLocalInput(data.endsAt));
  }, [data?.enabled, data?.startsAt, data?.endsAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: (payload: UpdateMaintenancePayload) => updateAdminMaintenance(payload),
    onSuccess: (res) => {
      qc.setQueryData(['admin-maintenance'], res);
      toast.success(res.status === 'active' ? 'Maintenance mode is ON.' : res.status === 'upcoming' ? 'Maintenance scheduled.' : 'Maintenance mode is OFF.');
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const status = data?.status ?? 'none';
  const target = status === 'upcoming' ? data?.startsAt ?? null : status === 'active' ? data?.endsAt ?? null : null;
  const countdown = useTargetCountdown(target, data?.serverTime);

  function turnOn() {
    save.mutate({ enabled: true, message, startsAt: toIso(startsAt), endsAt: toIso(endsAt) });
  }
  function turnOff() {
    save.mutate({ enabled: false, message: '', startsAt: null, endsAt: null });
  }

  const label = status === 'active' ? 'ON' : status === 'upcoming' ? 'SCHEDULED' : 'OFF';

  return (
    <div>
      <div className="mb-6">
        <div className="mb-1 text-[24px] font-extrabold">Maintenance mode</div>
        <div className="text-sm text-muted-foreground">
          Blocks the user app and API with a countdown screen. This admin console stays available.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SettingsCard icon={Wrench} title="Status" description="What users see right now." tint={status === 'active' ? 'gold' : 'neutral'}>
          <div className="space-y-3">
            <div className="text-3xl font-extrabold">{label}</div>
            {countdown && target && (
              <div className="text-sm text-muted-foreground">
                {status === 'upcoming' ? 'Starts in ' : 'Ends in '}
                <span className="font-bold tabular-nums text-foreground">{formatCountdown(countdown)}</span>
              </div>
            )}
            {status === 'active' && !data?.endsAt && (
              <div className="text-sm text-muted-foreground">No end time set - stays on until you turn it off.</div>
            )}
            {status !== 'none' && (
              <Button variant="destructive" disabled={save.isPending} onClick={turnOff}>
                {status === 'active' ? 'Turn off maintenance' : 'Cancel scheduled maintenance'}
              </Button>
            )}
          </div>
        </SettingsCard>

        <SettingsCard
          icon={Wrench}
          title={status === 'none' ? 'Enable maintenance' : 'Update maintenance'}
          description="Leave start empty to begin immediately; leave end empty to stay on until turned off."
          tint="blue"
        >
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="mm-message">Message shown to users</Label>
              <Textarea id="mm-message" rows={3} maxLength={500} value={message} placeholder="We're upgrading FlockText. We'll be back shortly." onChange={(e) => setMessage(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mm-start">Starts at (optional)</Label>
                <Input id="mm-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mm-end">Ends at (optional)</Label>
                <Input id="mm-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              </div>
            </div>
            <Button disabled={save.isPending} onClick={turnOn}>
              {save.isPending ? 'Saving…' : status === 'none' ? (startsAt ? 'Schedule maintenance' : 'Start maintenance now') : 'Save changes'}
            </Button>
          </div>
        </SettingsCard>
      </div>
    </div>
  );
}
