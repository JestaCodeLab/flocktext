import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, Loader2, Wrench } from 'lucide-react';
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
  const { data, isPending } = useQuery({
    queryKey: ['maintenance-status'],
    queryFn: fetchMaintenance,
    enabled: !isAdmin,
    // Poll faster while something is scheduled/running so the page recovers promptly.
    refetchInterval: status === 'none' ? 60_000 : 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  // Cover the app with a loader until the first status check answers, so a site that's under
  // maintenance never flashes before the takeover. Mounted-only (the marketing pages are
  // prerendered, so the loader must not be baked into that HTML) and capped at 4s so a slow
  // or failed status call can never leave the app hidden.
  const [mounted, setMounted] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    setMounted(true);
    const id = setTimeout(() => setGaveUp(true), 4000);
    return () => clearTimeout(id);
  }, []);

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

  if (isAdmin) return null;

  if (mounted && isPending && !state && !gaveUp) {
    return (
      <div role="status" aria-label="Loading" className="fixed inset-0 z-[100] flex items-center justify-center bg-background">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!state || status === 'none') return null;

  if (status === 'upcoming') {
    return (
      <div role="status" className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-[90] md:top-auto md:bottom-4 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-lg">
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
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-y-auto bg-background px-6 py-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary sm:mb-6 sm:h-16 sm:w-16">
        <Wrench className="h-6 w-6 sm:h-7 sm:w-7" />
      </div>
      <h1 className="mb-2 text-2xl font-extrabold sm:text-3xl">We'll be right back</h1>
      <p className="mb-8 max-w-md text-sm break-words sm:text-base text-muted-foreground">{state.message}</p>
      {state.endsAt && countdown ? (
        <>
          <div className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Expected back in</div>
          <div className="text-3xl font-extrabold tabular-nums sm:text-5xl">{formatCountdown(countdown)}</div>
        </>
      ) : (
        <div className="text-sm font-semibold text-muted-foreground">We'll be back as soon as we can.</div>
      )}
    </div>
  );
}
