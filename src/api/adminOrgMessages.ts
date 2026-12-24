import { adminApi } from '@/api/adminClient';
import type { DateRangeParams } from '@/lib/dateRange';
import type { MessageDetail, Paginated, ScheduledMessage } from '@/api/messages';

export type AdminOrgMessageStatus = 'delivered' | 'pending' | 'failed' | 'rejected';

export interface AdminOrgMessagesSummary {
  messagesSent: number;
  delivered: number;
  failed: number;
  submitted: number;
  deliveryRate: number;
  creditsUsed: number;
  scheduledCount: number;
}

export async function fetchAdminOrgMessagesSummary(orgId: string, range: DateRangeParams) {
  const { data } = await adminApi.get<AdminOrgMessagesSummary>(`/admin/organizations/${orgId}/messages/summary`, {
    params: range,
  });
  return data;
}

export interface AdminOrgMessagesChartBucket {
  date: string;
  label: string;
  sent: number;
  delivered: number;
  failed: number;
}

export async function fetchAdminOrgMessagesChart(orgId: string, range: DateRangeParams) {
  const { data } = await adminApi.get<{ buckets: AdminOrgMessagesChartBucket[] }>(
    `/admin/organizations/${orgId}/messages/chart`,
    { params: range }
  );
  return data;
}

export interface AdminOrgMessageStats {
  total: number;
  delivered: number;
  failed: number;
  pending: number;
  submitted: number;
  rejected: number;
  // Never attempted - the org's wallet ran out before this recipient's turn.
  skipped: number;
  // A large send still going out in the background: recipients not yet handed to the provider.
  queued?: number;
}

export interface AdminOrgMessageSummary {
  id: string;
  // 'sending' = still going out in the background; its numbers are not final and the send can't be resent/deleted yet.
  status?: 'sent' | 'sending';
  preview: string;
  recipients: string;
  senderId: string;
  date: string;
  segments: number;
  creditCost: number;
  source: 'web' | 'api' | 'automation';
  stats: AdminOrgMessageStats;
  // How many of stats.rejected failed specifically because the whole BMS call never
  // went through (a platform-side outage/low-balance issue, not a bad number) - see
  // services/messageSender.js's dispatch(). Lets the list flag "resend once BMS is
  // topped up" separately from ordinary per-number rejections.
  providerUnavailableCount: number;
}

export interface AdminOrgMessageListResponse {
  rows: AdminOrgMessageSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchAdminOrgMessages(
  orgId: string,
  status: AdminOrgMessageStatus | undefined,
  range: DateRangeParams,
  page: { page: number; pageSize: number }
) {
  const { data } = await adminApi.get<AdminOrgMessageListResponse>(`/admin/organizations/${orgId}/messages`, {
    params: { status, ...range, ...page },
  });
  return data;
}

export async function fetchAdminOrgScheduledMessages(
  orgId: string,
  range: DateRangeParams,
  page: { page: number; pageSize: number }
) {
  const { data } = await adminApi.get<Paginated<ScheduledMessage>>(`/admin/organizations/${orgId}/messages/scheduled`, {
    params: { ...range, ...page },
  });
  return data;
}

export async function fetchAdminOrgMessageRecipients(orgId: string, messageId: string) {
  const { data } = await adminApi.get<MessageDetail>(`/admin/organizations/${orgId}/messages/${messageId}/recipients`);
  return data;
}

// The message and its stats, with no recipient rows - rows then come a page at a time (see
// fetchAdminOrgMessageRecipientsPage), so opening a big send's report doesn't download them all.
export async function fetchAdminOrgMessageDetail(orgId: string, messageId: string) {
  const { data } = await adminApi.get<MessageDetail>(`/admin/organizations/${orgId}/messages/${messageId}/recipients`, { params: { summary: 1 } });
  return data;
}

export async function fetchAdminOrgMessageRecipientsPage(orgId: string, messageId: string, params: { status?: string; page: number; pageSize: number }) {
  const { data } = await adminApi.get<MessageDetail & { recipientsTotal: number }>(`/admin/organizations/${orgId}/messages/${messageId}/recipients`, { params });
  return { recipients: data.recipients, total: data.recipientsTotal };
}

// Full recipient CSV, streamed by the server.
export async function downloadAdminOrgMessageRecipientsCsv(orgId: string, messageId: string) {
  const { data } = await adminApi.get<Blob>(`/admin/organizations/${orgId}/messages/${messageId}/recipients/export`, { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `org-${orgId}-message-${messageId}-recipients.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export interface ResendPendingResult {
  id: string;
  stats: AdminOrgMessageStats;
  creditCost: number;
  walletBalanceCredits: number;
}

export async function refreshAdminOrgMessageStatus(orgId: string, messageId: string) {
  const { data } = await adminApi.post<{ stats: Record<string, number>; previous: Record<string, number>; changed: boolean }>(
    `/admin/organizations/${orgId}/messages/${messageId}/refresh-status`
  );
  return data;
}

export async function resendPendingMessage(orgId: string, messageId: string) {
  const { data } = await adminApi.post<ResendPendingResult>(
    `/admin/organizations/${orgId}/messages/${messageId}/resend-pending`
  );
  return data;
}

export async function resendFailedMessage(orgId: string, messageId: string) {
  const { data } = await adminApi.post<ResendPendingResult>(
    `/admin/organizations/${orgId}/messages/${messageId}/resend-failed`
  );
  return data;
}

export async function resendUndeliveredMessage(orgId: string, messageId: string) {
  const { data } = await adminApi.post<ResendPendingResult>(
    `/admin/organizations/${orgId}/messages/${messageId}/resend-undelivered`
  );
  return data;
}

export async function resendSkippedMessage(orgId: string, messageId: string) {
  const { data } = await adminApi.post<ResendPendingResult>(
    `/admin/organizations/${orgId}/messages/${messageId}/resend-skipped`
  );
  return data;
}

export async function resendOneRecipient(orgId: string, messageId: string, recipientId: string) {
  const { data } = await adminApi.post<ResendPendingResult>(
    `/admin/organizations/${orgId}/messages/${messageId}/recipients/${recipientId}/resend`
  );
  return data;
}

export interface DeleteRecipientResult {
  deleted: true;
  stats: AdminOrgMessageStats;
}

export async function deleteMessageRecipient(orgId: string, messageId: string, recipientId: string) {
  const { data } = await adminApi.delete<DeleteRecipientResult>(
    `/admin/organizations/${orgId}/messages/${messageId}/recipients/${recipientId}`
  );
  return data;
}

export interface DeleteMessageResult {
  deleted: true;
  walletBalanceCredits: number;
}

export async function deleteAdminOrgMessage(orgId: string, messageId: string) {
  const { data } = await adminApi.delete<DeleteMessageResult>(`/admin/organizations/${orgId}/messages/${messageId}`);
  return data;
}

export interface AdminOrgMessageExportRow {
  id: string;
  date: string;
  body: string;
  recipients: string;
  senderId: string;
  source: 'web' | 'api' | 'automation';
  total: number;
  delivered: number;
  failed: number;
  pending: number;
  submitted: number;
  rejected: number;
  creditCost: number;
}

export async function fetchAdminOrgMessagesExport(
  orgId: string,
  status: AdminOrgMessageStatus | undefined,
  range: DateRangeParams
) {
  const { data } = await adminApi.get<{ rows: AdminOrgMessageExportRow[] }>(
    `/admin/organizations/${orgId}/messages/export`,
    { params: { status, ...range } }
  );
  return data;
}
