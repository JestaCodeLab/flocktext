import { api } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import type { DateRangeParams } from '@/lib/dateRange';

// Message-sending endpoints validate this against the server-resolved active
// membership - if it doesn't match (e.g. the account was switched in another
// tab mid-flight), the server rejects the request rather than silently
// sending under the now-active org's sender ID/wallet.
function activeOrganizationId() {
  return useAuthStore.getState().session?.organization.id;
}

export interface PageParams {
  page: number;
  pageSize: number;
}

export interface Paginated<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type RecipientType = 'groups' | 'single' | 'selection' | 'all' | 'birthday' | 'list';
export type SendMode = 'now' | 'once' | 'recurring';
export type RecurringFreq = 'daily' | 'weekly' | 'monthly';

export interface SendMessagePayload {
  body: string;
  recipientType: RecipientType;
  groupIds?: string[];
  contactIds?: string[];
  recipients?: { phone: string; name?: string }[];
  phone?: string;
  recipientName?: string;
  templateId?: string | null;
  senderId?: string;
}

export interface SendMessageResult {
  id: string;
  // queued > 0 means a large send that is still going out in the background (the API
  // returns immediately for sends over ~1,000 recipients) - the numbers above are not final.
  stats: { total: number; delivered: number; failed: number; pending: number; rejected: number; submitted?: number; queued?: number };
  creditCost: number;
  walletBalanceCredits: number;
}

export async function sendMessage(payload: SendMessagePayload) {
  const { data } = await api.post<SendMessageResult>('/messages/send', { ...payload, organizationId: activeOrganizationId() });
  return data;
}

export interface ScheduleMessagePayload extends SendMessagePayload {
  sendMode: 'once' | 'recurring';
  scheduleDate?: string;
  recurringFreq?: RecurringFreq;
  recurringTime?: string;
  recurringDayOfWeek?: number;
  recurringDayOfMonth?: number;
}

export interface ScheduleMessageResult {
  id: string;
  scheduleDate: string;
  recipientCount: number;
  creditCost: number;
  walletBalanceCredits: number;
  insufficientCredits: boolean;
}

export async function scheduleMessage(payload: ScheduleMessagePayload) {
  const { data } = await api.post<ScheduleMessageResult>('/messages/schedule', {
    ...payload,
    organizationId: activeOrganizationId(),
  });
  return data;
}

export interface ScheduledMessage {
  id: string;
  body: string;
  recipientType: RecipientType;
  groups: { id: string; name: string }[];
  contactCount: number;
  phone?: string;
  recipientName?: string;
  // Only populated by the admin console's scheduled-messages endpoint (see
  // adminOrgMessagesController.serializeScheduled) - the org's own self-service
  // /messages/scheduled list doesn't need it since it's always the org's own IDs.
  senderId?: string;
  sendMode: SendMode;
  scheduleDate: string;
  recurringFreq?: RecurringFreq;
  recurringTime?: string;
  recurringDayOfWeek?: number;
  recurringDayOfMonth?: number;
  // Live credit check against the org's current balance (see messageController.serializeScheduled) -
  // recipientCount/creditCost are resolved the same way services/scheduler.js will at fire time,
  // so this stays accurate as contacts/groups/balance change after the message was scheduled.
  // Like senderId above, only populated by the org's own self-service endpoint, not the
  // admin console's (adminOrgMessagesController.serializeScheduled).
  recipientCount?: number;
  creditCost?: number;
  walletBalanceCredits?: number;
  insufficientCredits?: boolean;
}

export async function fetchScheduledMessages(range?: DateRangeParams, page?: PageParams) {
  const { data } = await api.get<Paginated<ScheduledMessage>>('/messages/scheduled', { params: { ...range, ...page } });
  return data;
}

export async function cancelScheduledMessage(id: string) {
  const { data } = await api.delete<{ cancelled: boolean }>(`/messages/scheduled/${id}`);
  return data;
}

export interface MessageStats {
  total: number;
  delivered: number;
  failed: number;
  pending: number;
  // Confirmed received by the SMS provider, still resolving toward delivered/failed -
  // distinct from `pending` (no confirmation from the provider yet at all).
  submitted: number;
  rejected: number;
  // Never attempted - the org's wallet ran out before this recipient's turn. Distinct
  // from `failed` (which did reach the network and wasn't delivered) - see
  // MessageRecipientRow.status and REASONS.INSUFFICIENT_CREDITS server-side.
  skipped: number;
  // Large background sends only: recipients not yet handed to the SMS provider. Absent/0 once done.
  queued?: number;
}

export interface MessageSummary {
  id: string;
  preview: string;
  recipientType: RecipientType;
  recipients: string;
  senderId: string;
  date: string;
  segments: number;
  creditCost: number;
  source: 'web' | 'api' | 'automation';
  // 'sending' = a large send still going out in the background (can be cancelled).
  status?: 'sent' | 'sending';
  stats: MessageStats;
}

export async function fetchMessages(status?: 'delivered' | 'failed' | 'rejected', range?: DateRangeParams, page?: PageParams) {
  const { data } = await api.get<Paginated<MessageSummary>>('/messages', { params: { status, ...range, ...page } });
  return data;
}

export interface MessageRecipientRow {
  id: string;
  name: string;
  phone: string;
  status: 'pending' | 'submitted' | 'delivered' | 'failed' | 'rejected' | 'skipped';
  // Technical/admin-facing cause - shown only in the Admin Console.
  reason: string;
  // Friendly, org-facing version of the same outcome - shown in the org's own reports.
  userReason: string;
  deliveredAt: string | null;
  // Only populated by the admin-facing recipients endpoints (see api/adminOrgMessages.ts) -
  // undefined on the org self-service endpoint this type is also shared with.
  provider?: 'arkesel' | 'bms' | 'hubtel' | null;
  // Set once services/deliveryEscalation.js resends this recipient through the backup
  // provider - admin-only, same as provider above.
  escalatedAt?: string | null;
  // Last time this recipient's status changed - admin-only. Used to timestamp a failed
  // recipient's resolution, since only `deliveredAt` is set for the delivered case.
  updatedAt?: string;
  // Set (to the resend attempt's live status) once this failed/rejected recipient has been
  // resent via "Resend to N rejected" or the per-row resend - lets the UI show what actually happened next instead
  // of leaving a bare, seemingly-unresolved "failed" badge. null/undefined = never resent.
  resentStatus?: 'pending' | 'submitted' | 'delivered' | 'failed' | 'rejected' | 'skipped' | null;
}

export interface MessageDetail {
  id: string;
  // 'sending' while a large send is still going out - `recipients` is empty until it ends.
  status?: 'sent' | 'sending';
  // True once a cancel has been requested but the in-flight chunk hasn't finished yet.
  cancelRequested?: boolean;
  body: string;
  date: string;
  senderId: string;
  creditCost: number;
  // Lets the UI compute "resending to N skipped needs X credits" (X = segments *
  // stats.skipped) without a separate round trip.
  segments: number;
  source: 'web' | 'api' | 'automation';
  stats: MessageStats;
  // Admin-only (undefined on the org self-service endpoint) - how many of stats.rejected
  // failed because the whole BMS call never went through, a platform-side issue rather
  // than a bad number. See adminOrgMessagesController.js's `recipients`.
  providerUnavailableCount?: number;
  // Admin endpoint only: figures the delivery timeline needs, computed server-side because the
  // report no longer holds every recipient row to derive them from.
  timeline?: { escalatedCount: number; firstEscalatedAt: string | null; lastUpdatedAt: string | null };
  recipients: MessageRecipientRow[];
}

// The message and its stats, without any recipient rows - what the report loads first.
// Rows come a page at a time from fetchMessageRecipientsPage, so opening the report of a send
// to tens of thousands of people never downloads them all.
export async function fetchMessageDetail(id: string) {
  const { data } = await api.get<MessageDetail>(`/messages/${id}/recipients`, { params: { summary: 1 } });
  return data;
}

export async function fetchMessageRecipientsPage(id: string, params: { status?: string; page: number; pageSize: number }) {
  const { data } = await api.get<MessageDetail & { recipientsTotal: number }>(`/messages/${id}/recipients`, { params });
  return { recipients: data.recipients, total: data.recipientsTotal };
}

// Full recipient CSV, streamed by the server (the browser only ever holds one page).
export async function downloadMessageRecipientsCsv(id: string) {
  const { data } = await api.get<Blob>(`/messages/${id}/recipients/export`, { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `message-${id}-recipients.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export type RefreshStatusResult = { stats: Record<string, number>; previous: Record<string, number>; changed: boolean };

export async function refreshMessageStatus(id: string) {
  const { data } = await api.post<RefreshStatusResult>(`/messages/${id}/refresh-status`, {});
  return data;
}

export async function cancelSendingMessage(id: string) {
  const { data } = await api.post<{ id: string; status: string; stopped: boolean }>(`/messages/${id}/cancel`, {});
  return data;
}

export async function resendFailedMessage(id: string) {
  const { data } = await api.post<SendMessageResult>(`/messages/${id}/resend-failed`, { organizationId: activeOrganizationId() });
  return data;
}

// Failed = BMS "Not Delivered" (already billed) - a separate bulk action from
// resendFailedMessage above, which only covers rejected recipients.
export async function resendUndeliveredMessage(id: string) {
  const { data } = await api.post<SendMessageResult>(`/messages/${id}/resend-undelivered`, { organizationId: activeOrganizationId() });
  return data;
}

export async function resendSkippedMessage(id: string) {
  const { data } = await api.post<SendMessageResult>(`/messages/${id}/resend-skipped`, { organizationId: activeOrganizationId() });
  return data;
}

export async function resendOneRecipient(id: string, recipientId: string) {
  const { data } = await api.post<SendMessageResult>(`/messages/${id}/recipients/${recipientId}/resend`, { organizationId: activeOrganizationId() });
  return data;
}

export async function deleteMessageRecipient(id: string, recipientId: string) {
  const { data } = await api.delete<{ deleted: boolean; stats: MessageStats }>(`/messages/${id}/recipients/${recipientId}`);
  return data;
}

