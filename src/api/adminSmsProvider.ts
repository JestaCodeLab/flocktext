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
