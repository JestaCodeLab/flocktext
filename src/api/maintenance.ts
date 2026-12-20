import { api } from '@/api/client';
import { adminApi } from '@/api/adminClient';

export type MaintenanceStatus = 'none' | 'upcoming' | 'active';

export interface MaintenanceState {
  status: MaintenanceStatus;
  enabled: boolean;
  message: string;
  startsAt: string | null;
  endsAt: string | null;
  serverTime: string;
}

export interface UpdateMaintenancePayload {
  enabled: boolean;
  message: string;
  startsAt: string | null;
  endsAt: string | null;
}

export async function fetchMaintenance() {
  const { data } = await api.get<MaintenanceState>('/public/maintenance');
  return data;
}

export async function fetchAdminMaintenance() {
  const { data } = await adminApi.get<MaintenanceState>('/admin/maintenance');
  return data;
}

export async function updateAdminMaintenance(payload: UpdateMaintenancePayload) {
  const { data } = await adminApi.put<MaintenanceState>('/admin/maintenance', payload);
  return data;
}
