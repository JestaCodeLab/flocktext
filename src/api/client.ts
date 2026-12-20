import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/store/authStore';
import type { MaintenanceState } from '@/api/maintenance';
import { useMaintenanceStore } from '@/store/maintenanceStore';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  // Lets the backend tell web signups apart from the mobile app's, which sends
  // this same header with 'mobile' - see api/controllers/authController.js signup.
  headers: { 'X-Client-Platform': 'web' },
});

api.interceptors.request.use((config) => {
  const { accessToken } = useAuthStore.getState();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const { refreshToken, setTokens, clear } = useAuthStore.getState();
  if (!refreshToken) throw new Error('No refresh token.');

  try {
    const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh`, { refreshToken });
    // The refresh token is rotated server-side on every use (old one is
    // invalidated), so the new one must be persisted too, not just the access token.
    setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch (err) {
    clear();
    throw err;
  }
}

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    // The API answers 503 + a `maintenance` payload to everything while maintenance is active -
    // show the maintenance screen right away rather than waiting for the next status poll.
    const maintenance = (error.response?.data as { maintenance?: MaintenanceState } | undefined)?.maintenance;
    if (error.response?.status === 503 && maintenance) useMaintenanceStore.getState().set(maintenance);

    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const isAuthRoute = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');

    if (error.response?.status === 401 && original && !original._retry && !isAuthRoute) {
      original._retry = true;
      try {
        refreshPromise ??= refreshAccessToken();
        const token = await refreshPromise;
        refreshPromise = null;
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      } catch (refreshError) {
        refreshPromise = null;
        // A hard redirect here would wipe the idle-logout modal.
        if (!useAuthStore.getState().idleExpired) window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function apiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(error)) {
    return (error.response?.data as { message?: string } | undefined)?.message || fallback;
  }
  return fallback;
}
