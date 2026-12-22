import { adminApi } from '@/api/adminClient';

export type SmsProviderName = 'bms' | 'arkesel';

export interface SmsProviderInfo {
  active: SmsProviderName;
  providers: Record<SmsProviderName, { configured: boolean }>;
}

export async function fetchSmsProvider() {
  const { data } = await adminApi.get<SmsProviderInfo>('/admin/sms-provider');
  return data;
}

export async function updateSmsProvider(provider: SmsProviderName) {
  const { data } = await adminApi.put<SmsProviderInfo>('/admin/sms-provider', { provider });
  return data;
}

export type ArkeselSenderStatus = 'not_submitted' | 'pending' | 'approved' | 'rejected' | 'block' | 'unknown';

export interface ArkeselSenderOverview {
  total: number;
  counts: Partial<Record<ArkeselSenderStatus, number>>;
  items: { senderId: string; organizationName: string; arkeselStatus: ArkeselSenderStatus; comment: string }[];
}

export async function fetchArkeselSenderIds() {
  const { data } = await adminApi.get<ArkeselSenderOverview>('/admin/sms-provider/arkesel/sender-ids');
  return data;
}

export async function registerAllArkeselSenderIds() {
  const { data } = await adminApi.post<{ total: number; submitted: string[]; skipped: string[]; failed: { senderId: string; error: string }[] }>(
    '/admin/sms-provider/arkesel/sender-ids/register-all'
  );
  return data;
}

export async function syncArkeselSenderIds() {
  const { data } = await adminApi.post<{ checked: number; failed: number }>('/admin/sms-provider/arkesel/sender-ids/sync');
  return data;
}
