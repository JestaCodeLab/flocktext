import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, Wrench } from 'lucide-react';
import { fetchMaintenance } from '@/api/maintenance';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { formatCountdown, useTargetCountdown } from '@/hooks/useTargetCountdown';

// Mounted once at the app root. Polls the public status endpoint and renders either a
// floating "starts in …" pill (upcoming) or a full-screen takeover (active). The admin
// console is exempt - the API still serves it during maintenance so it can be switched off.
export function MaintenanceNotice() {
  const { pathname } = useLocation();
  const state = useMaintenanceStore((s) => s.state);
  const setState = useMaintenanceStore((s) => s.set);
  const isAdmin = pathname.startsWith('/admin');

  const status = state?.status ?? 'none';
  const { data } = useQuery({
    queryKey: ['maintenance-status'],
    queryFn: fetchMaintenance,
    enabled: !isAdmin,
    // Poll faster while something is scheduled/running so the page recovers promptly.
    refetchInterval: status === 'none' ? 60_000 : 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  useEffect(() => {
    if (data) setState(data);
  }, [data, setState]);

  const target = status === 'upcoming' ? state?.startsAt ?? null : status === 'active' ? state?.endsAt ?? null : null;
  const countdown = useTargetCountdown(target, state?.serverTime);

  // When the clock runs out, re-sync with the server instead of trusting the local timer.
  useEffect(() => {
    if (!countdown || countdown.totalSeconds > 0) return;
    const id = setTimeout(() => {
      fetchMaintenance().then(setState).catch(() => {});
    }, 1500);
    return () => clearTimeout(id);
  }, [countdown, setState]);

  if (isAdmin || !state || status === 'none') return null;

  if (status === 'upcoming') {
    return (
      <div role="status" className="fixed bottom-4 left-1/2 z-[90] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-lg">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chart-1/15 text-chart-1">
          <Clock className="h-[18px] w-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold">Scheduled maintenance in {countdown ? formatCountdown(countdown) : '…'}</div>
          <div className="truncate text-xs text-muted-foreground">{state.message}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-y-auto bg-background px-6 text-center">
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary">
        <Wrench className="h-7 w-7" />
      </div>
      <h1 className="mb-2 text-[26px] font-extrabold">We'll be right back</h1>
      <p className="mb-8 max-w-md text-sm text-muted-foreground">{state.message}</p>
      {state.endsAt && countdown ? (
        <>
          <div className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Expected back in</div>
          <div className="text-4xl font-extrabold tabular-nums">{formatCountdown(countdown)}</div>
        </>
      ) : (
        <div className="text-sm font-semibold text-muted-foreground">We'll be back as soon as we can.</div>
      )}
    </div>
  );
}
