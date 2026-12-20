import { useEffect, useState } from 'react';

export interface CountdownParts {
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

// Counts down to an ISO timestamp. `serverTime` (when given) calibrates for client clock skew,
// so a user with a wrong system clock still sees the real time remaining.
export function useTargetCountdown(target: string | null, serverTime?: string | null): CountdownParts | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!target) return;
    const offset = serverTime ? new Date(serverTime).getTime() - Date.now() : 0;
    const tick = () => setNow(Date.now() + offset);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target, serverTime]);

  if (!target) return null;
  const totalSeconds = Math.max(0, Math.ceil((new Date(target).getTime() - now) / 1000));
  return {
    totalSeconds,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function formatCountdown(c: CountdownParts) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hms = `${pad(c.hours)}:${pad(c.minutes)}:${pad(c.seconds)}`;
  return c.days > 0 ? `${c.days}d ${hms}` : hms;
}
