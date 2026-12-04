import { create } from 'zustand';
import type { Session } from '@/types';

interface AuthState {
  session: Session | null;
  accessToken: string | null;
  refreshToken: string | null;
  // True after an idle logout, until the user clicks through the modal.
  idleExpired: boolean;
  expireForIdle: () => void;
  acknowledgeIdle: () => void;
  setSession: (session: Session, accessToken: string, refreshToken: string) => void;
  setAccessToken: (accessToken: string) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  updateOrganization: (patch: Partial<Session['organization']>) => void;
  updateUser: (patch: Partial<Session['user']>) => void;
  updateMembership: (patch: Partial<Session['membership']>) => void;
  clear: () => void;
}

const STORAGE_KEY = 'flocktext.auth';
// Shared across tabs, so activity in one keeps the others signed in.
export const LAST_ACTIVITY_KEY = 'flocktext.lastActivity';

// The newest refresh token, which another tab may have rotated since this one loaded.
export function persistedRefreshToken() {
  return loadPersisted().refreshToken;
}

function loadPersisted(): Pick<AuthState, 'session' | 'accessToken' | 'refreshToken'> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { session: null, accessToken: null, refreshToken: null };
    return JSON.parse(raw);
  } catch {
    return { session: null, accessToken: null, refreshToken: null };
  }
}

function persist(state: Pick<AuthState, 'session' | 'accessToken' | 'refreshToken'>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ...loadPersisted(),
  idleExpired: false,

  expireForIdle: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ session: null, accessToken: null, refreshToken: null, idleExpired: true });
  },

  acknowledgeIdle: () => set({ idleExpired: false }),

  setSession: (session, accessToken, refreshToken) => {
    const next = { session, accessToken, refreshToken };
    persist(next);
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    set({ ...next, idleExpired: false });
  },

  setAccessToken: (accessToken) => {
    const next = { session: get().session, accessToken, refreshToken: get().refreshToken };
    persist(next);
    set({ accessToken });
  },

  setTokens: (accessToken, refreshToken) => {
    const next = { session: get().session, accessToken, refreshToken };
    persist(next);
    set({ accessToken, refreshToken });
  },

  updateOrganization: (patch) => {
    const session = get().session;
    if (!session) return;
    const nextSession = { ...session, organization: { ...session.organization, ...patch } };
    const next = { session: nextSession, accessToken: get().accessToken, refreshToken: get().refreshToken };
    persist(next);
    set({ session: nextSession });
  },

  updateUser: (patch) => {
    const session = get().session;
    if (!session) return;
    const nextSession = { ...session, user: { ...session.user, ...patch } };
    const next = { session: nextSession, accessToken: get().accessToken, refreshToken: get().refreshToken };
    persist(next);
    set({ session: nextSession });
  },

  updateMembership: (patch) => {
    const session = get().session;
    if (!session) return;
    const nextSession = { ...session, membership: { ...session.membership, ...patch } };
    const next = { session: nextSession, accessToken: get().accessToken, refreshToken: get().refreshToken };
    persist(next);
    set({ session: nextSession });
  },

  clear: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ session: null, accessToken: null, refreshToken: null });
  },
}));
