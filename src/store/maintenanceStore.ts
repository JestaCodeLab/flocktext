import { create } from 'zustand';
import type { MaintenanceState } from '@/api/maintenance';

interface MaintenanceStoreState {
  state: MaintenanceState | null;
  set: (state: MaintenanceState) => void;
}

// Fed by the status poller (MaintenanceNotice) and by the axios interceptor in api/client.ts,
// which sees a 503 the instant maintenance begins - before the next poll would.
export const useMaintenanceStore = create<MaintenanceStoreState>((set) => ({
  state: null,
  set: (state) => set({ state }),
}));
