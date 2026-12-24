import { api } from '@/api/client';
import type { DateRangeParams } from '@/lib/dateRange';
import type { PreviewRow } from '@/lib/contactImport';

export interface Contact {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  dateOfBirth?: string;
  source: 'manual' | 'csv_import' | 'self_registration';
  phone: string;
  groups: { id: string; name: string }[];
  groupsText: string;
  date: string;
}

export async function fetchContacts(search?: string, range?: DateRangeParams) {
  const { data } = await api.get<Contact[]>('/contacts', { params: { ...(search ? { search } : undefined), ...range } });
  return data;
}

export interface ContactListResponse {
  rows: Contact[];
  total: number;
  page: number;
  pageSize: number;
}

// Pagination is opt-in server-side (see api/controllers/contactController.js) - only this
// function passes `page`, so only this function gets the paginated envelope back. Plain
// fetchContacts() above (used by search pickers and the birthdays view) is untouched.
export async function fetchContactsPage(params: { page: number; pageSize?: number; search?: string; range?: DateRangeParams }) {
  const { page, pageSize, search, range } = params;
  const { data } = await api.get<ContactListResponse>('/contacts', {
    params: { page, pageSize, ...(search ? { search } : undefined), ...range },
  });
  return data;
}

export async function fetchContactsCount() {
  const { data } = await api.get<{ count: number }>('/contacts/count');
  return data.count;
}

export async function fetchContactPhones() {
  const { data } = await api.get<{ phones: string[] }>('/contacts/phones');
  return data.phones;
}

export async function createContact(payload: {
  firstName?: string;
  lastName?: string;
  phone: string;
  dateOfBirth?: string;
  groupIds?: string[];
}) {
  const { data } = await api.post<Contact>('/contacts', payload);
  return data;
}

export async function fetchBirthdays() {
  const { data } = await api.get<Contact[]>('/contacts', { params: { hasDob: true } });
  return data;
}

export async function updateContact(id: string, payload: { firstName?: string; lastName?: string; phone: string; dateOfBirth?: string }) {
  const { data } = await api.patch<Contact>(`/contacts/${id}`, payload);
  return data;
}

export async function deleteContact(id: string) {
  const { data } = await api.delete<{ deleted: boolean }>(`/contacts/${id}`);
  return data;
}

export async function bulkDeleteContacts(ids: string[]) {
  const { data } = await api.post<{ deleted: number }>('/contacts/bulk-delete', { ids });
  return data;
}

// Deletes EVERY contact matching the contacts list's current search/date filter, across
// all pages. `expectedCount` is the total the user saw and confirmed - the server refuses
// (409) if the real count has since changed, so nothing unseen is ever deleted.
export async function bulkDeleteMatchingContacts(params: { expectedCount: number; search?: string; range?: DateRangeParams }) {
  const { expectedCount, search, range } = params;
  const { data } = await api.post<{ deleted: number }>('/contacts/bulk-delete', {
    all: true,
    expectedCount,
    filter: { ...(search ? { search } : undefined), ...range },
  });
  return data;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: { row: number | null; reason: string }[];
  contactIds: string[];
}

export type ImportFileFormat = 'csv' | 'xlsx' | 'txt' | 'pdf';

export interface ImportPreviewResult {
  rows: PreviewRow[];
  errors: { row: number; reason: string }[];
}

export async function previewImportFile(file: File, format: ImportFileFormat) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('format', format);
  const { data } = await api.post<ImportPreviewResult>('/contacts/import/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export type ImportMethod = 'file_upload' | 'copy_paste' | 'phone_contacts';

export async function importContacts(rows: PreviewRow[], groupId?: string, method: ImportMethod = 'file_upload') {
  const { data } = await api.post<ImportResult>('/contacts/import', { rows, groupId, method });
  return data;
}

// CSV/TXT templates are simple enough to build client-side (see ImportContactsWizard) -
// XLSX/PDF need a real binary file, generated server-side.
export async function fetchImportTemplateFile(format: 'xlsx' | 'pdf') {
  const { data } = await api.get<Blob>('/contacts/import/template', { params: { format }, responseType: 'blob' });
  return data;
}

export interface Group {
  id: string;
  name: string;
  count: number;
}

export async function fetchGroups() {
  const { data } = await api.get<Group[]>('/groups');
  return data;
}

export async function createGroup(name: string) {
  const { data } = await api.post<Group>('/groups', { name });
  return data;
}

export async function updateGroup(id: string, name: string) {
  const { data } = await api.patch<Group>(`/groups/${id}`, { name });
  return data;
}

export async function deleteGroup(id: string) {
  const { data } = await api.delete<{ deleted: boolean }>(`/groups/${id}`);
  return data;
}

export interface GroupDetail extends Group {
  members: Contact[];
}

export async function fetchGroupDetail(id: string) {
  const { data } = await api.get<GroupDetail>(`/groups/${id}`);
  return data;
}

export async function addContactsToGroup(id: string, contactIds: string[]) {
  const { data } = await api.post<{ added: number }>(`/groups/${id}/contacts`, { contactIds });
  return data;
}

export async function removeContactsFromGroup(id: string, contactIds: string[]) {
  const { data } = await api.delete<{ removed: number }>(`/groups/${id}/contacts`, { data: { contactIds } });
  return data;
}
