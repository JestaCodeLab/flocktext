import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { logout } from '@/api/auth';
import { LAST_ACTIVITY_KEY, persistedRefreshToken, useAuthStore } from '@/store/authStore';

const IDLE_LIMIT_MS = 10 * 60 * 1000;
const CHECK_EVERY_MS = 5 * 1000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'wheel', 'touchstart'];

export function useIdleLogout() {
  const signedIn = useAuthStore((s) => Boolean(s.accessToken));
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!signedIn) return;

    const lastActivity = () => Number(localStorage.getItem(LAST_ACTIVITY_KEY)) || 0;
    const touch = () => localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    if (!lastActivity()) touch();

    let done = false;
    function expireIfIdle() {
      if (done || Date.now() - lastActivity() < IDLE_LIMIT_MS) return done;
      done = true;
      const refreshToken = persistedRefreshToken();
      useAuthStore.getState().expireForIdle();
      queryClient.clear();
      // Best-effort revoke; the local session is already gone either way.
      if (refreshToken) logout(refreshToken).catch(() => {});
      return true;
    }

    // Check before recording: the first mouse move after a sleeping laptop wakes
    // must not count as activity that rescues an expired session.
    function onActivity() {
      if (!expireIfIdle() && Date.now() - lastActivity() > 1000) touch();
    }

    expireIfIdle();
    const interval = setInterval(expireIfIdle, CHECK_EVERY_MS);
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', expireIfIdle);

    return () => {
      clearInterval(interval);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
      document.removeEventListener('visibilitychange', expireIfIdle);
    };
  }, [signedIn, queryClient]);
}
