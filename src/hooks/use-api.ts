'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export interface KnowledgeItem {
  id: string; title: string; type: string; area: string; owner: string; ownerId: string;
  status: 'Draft' | 'Review' | 'Verified' | 'Outdated' | 'Archived' | 'Rejected';
  confidentiality: 'Internal' | 'Restricted';
  updatedAt: string; reviewDate: string | null; coverage: number; description: string;
  steps: string[]; exceptions: string[]; contacts: string[]; gaps: string[];
  source?: string | null; sourceInterviewId?: string | null; verifiedAt?: string | null; verifiedBy?: string | null;
  reviewNote?: string | null; versions: { version: number; editedBy: string; at: string | null }[];
  documents: { id: string; name: string; type: string; status: string }[];
}
export interface Risk {
  id: string; title: string; owner: string; ownerId: string; level: string; score: number; area: string; summary: string;
  factors: { expertise: number; documentation: number; freshness: number; backup: number };
  reasons: string[]; itemCount: number; experts: string[];
}
export interface TransferTask { id: string; title: string; status: 'Pending' | 'In Progress' | 'Completed'; evidence?: string }
export interface Transfer {
  id: string; title: string; area: string; owner: string; ownerId: string; successor: string; successorId: string;
  status: string; progress: number; due: string | null; taskCount: number; completedTasks: number;
  tasks: TransferTask[]; readinessNote: string | null; verifiedBy: string | null;
}
export interface Document {
  id: string; name: string; type: string; status: string; size: string; updatedAt: string; linkedItems: number; area: string; preview: string;
  uploadedBy: string; uploadedById: string; words: number;
  linked: { id: string; title: string; status: string }[];
}
export interface DocumentDetail extends Document { text: string; truncated: boolean }
export interface Activity { id: string; title: string; detail: string; time: string; tone: string }
export interface DashboardSummary {
  areas: number; items: number; verified: number; criticalRisks: number; activeTransfers: number;
  healthScore: number; healthDelta: number; reviewCount: number;
  onboarding: {
    steps: { key: string; title: string; detail: string; href: string; done: boolean }[];
    completed: number; total: number; done: boolean;
  };
}
export interface Interview {
  id: string; area: string; topic: string; mode: string; status: 'In Progress' | 'Completed'; progress: number;
  coverage: { slot: string; label: string; covered: boolean }[];
  messages: { role: 'assistant' | 'user'; slot?: string; text: string; at: string }[];
  currentQuestion: { slot?: string; text: string } | null; knowledgeId: string | null; provider: string; updatedAt: string;
}
export interface SessionUser { id: string; name: string; email: string; role: string; team: string }
export interface OrgSettings {
  reviewIntervalDays: 30 | 60 | 90 | 180;
  showCitations: boolean;
  allowResume: boolean;
  defaultInterviewMode: 'text' | 'voice';
  requireReviewNote: boolean;
}
export interface Session {
  user: SessionUser; org: { id: string; name: string; plan: string }; settings: OrgSettings;
}
export interface OrgInfo {
  org: { id: string; name: string; plan: string }; settings: OrgSettings;
  stats?: { people: number; items: number; documents: number; interviews: number };
}
export interface OrgUser extends SessionUser { orgId: string; ownedItems: number }
export interface AskResult {
  answer: string; confidence: string; sources: string[]; provider: string; citationsHidden?: boolean;
  citations: { n: number; id: string; title: string; owner: string; verifiedAt: string | null }[];
}

async function api<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? 'GET',
    headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined' && !url.startsWith('/api/auth/')) {
    // Stale or invalid session: clear the cookie, then go to sign-in.
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

function useGet<T>(key: unknown[], url: string, enabled = true) {
  return useQuery({ queryKey: key, queryFn: () => api<T>(url), enabled, staleTime: 15_000 });
}

export const getGetKnowledgeQueryKey = (id: string) => ['knowledge', id];
export const getListKnowledgeQueryKey = (params?: { query?: string; status?: string }) => ['knowledge', params];

function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export const useHealthCheck = () => useGet<{ status: string; providers?: Record<string, string> }>(['health'], '/api/healthz');
export const useSession = () => useGet<Session>(['session'], '/api/session');
export const useGetDashboardSummary = () => useGet<DashboardSummary>(['dashboard-summary'], '/api/dashboard/summary');
export function useListKnowledge(params?: { query?: string; status?: string }) {
  const sp = new URLSearchParams();
  if (params?.query) sp.set('query', params.query);
  if (params?.status && params.status !== 'All') sp.set('status', params.status);
  const qs = sp.toString();
  return useGet<KnowledgeItem[]>(getListKnowledgeQueryKey(params), `/api/knowledge${qs ? `?${qs}` : ''}`);
}
export const useGetKnowledge = (id: string) => useGet<KnowledgeItem>(getGetKnowledgeQueryKey(id), `/api/knowledge/${id}`, Boolean(id));
export const useListRisks = () => useGet<Risk[]>(['risks'], '/api/risks');
export const useListTransfers = () => useGet<Transfer[]>(['transfers'], '/api/transfers');
export const useListDocuments = () => useGet<Document[]>(['documents'], '/api/documents');
export const useListActivity = () => useGet<Activity[]>(['activity'], '/api/activity');
export const useListInterviews = () => useGet<Interview[]>(['interviews'], '/api/interviews');
export const useListUsers = () => useGet<OrgUser[]>(['users'], '/api/users');
export const useOrg = () => useGet<OrgInfo>(['org'], '/api/org');
export const useDocument = (id: string | null) => useGet<DocumentDetail>(['document', id], `/api/documents/${id}`, Boolean(id));

export function useUpdateOrg() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (data: { name?: string; settings?: Partial<OrgSettings> }) => api<OrgInfo>('/api/org', { method: 'PATCH', body: data }),
    onSuccess: invalidate,
  });
}

export function useUpdateDocument() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; link?: string; unlink?: string; area?: string }) =>
      api<Document>(`/api/documents/${id}`, { method: 'PATCH', body: data }),
    onSuccess: invalidate,
  });
}

export function useDeleteDocument() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api(`/api/documents/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useRemoveUser() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api(`/api/users/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: (data: { email: string; password: string }) => api<Session>('/api/auth/login', { method: 'POST', body: data }),
  });
}

export function useSignup() {
  return useMutation({
    mutationFn: (data: { name: string; email: string; password: string; organization: string }) =>
      api<Session>('/api/auth/signup', { method: 'POST', body: data }),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => qc.clear(),
  });
}

export function useAddUser() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (data: { name: string; email: string; password: string; role: string; team?: string }) =>
      api<OrgUser>('/api/users', { method: 'POST', body: data }),
    onSuccess: invalidate,
  });
}

export function useReviewKnowledge() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; decision: string; note?: string; title?: string; description?: string; steps?: string[]; exceptions?: string[] }) =>
      api<KnowledgeItem>(`/api/knowledge/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useCreateTransfer() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ data }: { data: { title: string; successorId?: string; successor?: string; ownerId?: string; area?: string } }) =>
      api<Transfer>('/api/transfers', { method: 'POST', body: data }),
    onSuccess: invalidate,
  });
}

export function useUpdateTransferTask() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ transferId, taskId, status, evidence }: { transferId: string; taskId: string; status: string; evidence?: string }) =>
      api<Transfer>(`/api/transfers/${transferId}/tasks/${taskId}`, { method: 'PATCH', body: { status, evidence } }),
    onSuccess: invalidate,
  });
}

export function useVerifyTransfer() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => api<Transfer>(`/api/transfers/${id}/verify`, { method: 'POST', body: { note } }),
    onSuccess: invalidate,
  });
}

export function useAskAssistant() {
  return useMutation({
    mutationFn: ({ data }: { data: { question: string } }) => api<AskResult>('/api/assistant/ask', { method: 'POST', body: data }),
  });
}

export function useCreateInterview() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ data }: { data: { area: string; topic?: string; mode: string } }) =>
      api<Interview>('/api/interviews', { method: 'POST', body: data }),
    onSuccess: invalidate,
  });
}

export function useAnswerInterview() {
  return useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: string }) =>
      api<Interview>(`/api/interviews/${id}/answer`, { method: 'POST', body: { answer } }),
  });
}

export function useCompleteInterview() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api<{ interview: Interview; knowledge: KnowledgeItem }>(`/api/interviews/${id}/complete`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

export function useUploadDocument() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (data: { name: string; text?: string; base64?: string; sizeBytes: number; area?: string; knowledgeId?: string }) =>
      api<Document>('/api/documents', { method: 'POST', body: data }),
    onSuccess: invalidate,
  });
}

export function useSetRole() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => api<OrgUser>(`/api/users/${id}`, { method: 'PATCH', body: { role } }),
    onSuccess: invalidate,
  });
}

export function useResetDemo() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: () => api('/api/admin/reset', { method: 'POST' }), onSuccess: invalidate });
}

export interface Handover {
  id: string; title: string; area: string; type: string;
  expert: { name: string; team: string; role: string };
  generatedAt: string; status: string; verifiedBy: string | null; verifiedAt: string | null;
  coverage: number; provider: string; mode: string; knowledgeId: string | null;
  summary: string; steps: string[]; exceptions: string[]; contacts: string[]; tools: string[];
  readiness: string[]; gaps: string[];
  transfer: { title: string; successor: string; status: string; progress: number; due: string | null } | null;
  risk: { level: string; score: number; reasons: string[] } | null;
  transcript: { question: string; answer: string }[];
}
export const useHandover = (id: string) => useGet<Handover>(['handover', id], `/api/handover/${id}`, Boolean(id));
