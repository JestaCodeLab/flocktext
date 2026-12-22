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
  items: {
    senderId: string;
    organizationName: string;
    purpose: string;
    arkeselStatus: ArkeselSenderStatus;
    comment: string;
    lastCheckedAt: string | null;
  }[];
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
  const { data } = await adminApi.post<{ checked: number; failed: number; remaining: number }>('/admin/sms-provider/arkesel/sender-ids/sync');
  return data;
}

export async function registerArkeselSenderId(senderId: string) {
  const { data } = await adminApi.post<{ ok: boolean }>('/admin/sms-provider/arkesel/sender-ids/register', { senderId });
  return data;
}

export async function checkArkeselSenderId(senderId: string) {
  const { data } = await adminApi.post<{ ok: boolean }>('/admin/sms-provider/arkesel/sender-ids/check', { senderId });
  return data;
}
