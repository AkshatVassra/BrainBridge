'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Activity,
  DashboardSummary,
  Document,
  KnowledgeItem,
  Risk,
  Transfer,
} from '@/lib/data';

export const getGetKnowledgeQueryKey = (id: string) => ['knowledge', id];
export const getListKnowledgeQueryKey = (params?: { query?: string; status?: string }) => ['knowledge', params];
export const getListTransfersQueryKey = () => ['transfers'];
export const getListRisksQueryKey = () => ['risks'];
export const getDashboardSummaryQueryKey = () => ['dashboard-summary'];
export const getListDocumentsQueryKey = () => ['documents'];
export const getListActivityQueryKey = () => ['activity'];
export const getHealthCheckQueryKey = () => ['health'];

export function useHealthCheck() {
  return useQuery({
    queryKey: getHealthCheckQueryKey(),
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    queryFn: async () => {
      const res = await fetch('/api/healthz');
      if (!res.ok) throw new Error('Health check failed');
      return res.json() as Promise<{ status: string }>;
    },
  });
}

export function useGetDashboardSummary() {
  return useQuery({
    queryKey: getDashboardSummaryQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/dashboard/summary');
      if (!res.ok) throw new Error('Failed to fetch dashboard summary');
      return res.json() as Promise<DashboardSummary>;
    },
  });
}

export function useListKnowledge(params?: { query?: string; status?: string }) {
  return useQuery({
    queryKey: getListKnowledgeQueryKey(params),
    queryFn: async () => {
      const queryParams = new URLSearchParams();
      if (params?.query) queryParams.set('query', params.query);
      if (params?.status && params.status !== 'All') queryParams.set('status', params.status);
      const url = `/api/knowledge${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch knowledge');
      return res.json() as Promise<KnowledgeItem[]>;
    },
  });
}

export function useGetKnowledge(id: string, options?: { query?: { enabled?: boolean; queryKey?: any[] } }) {
  return useQuery({
    queryKey: options?.query?.queryKey ?? getGetKnowledgeQueryKey(id),
    enabled: options?.query?.enabled ?? Boolean(id),
    queryFn: async () => {
      const res = await fetch(`/api/knowledge/${id}`);
      if (!res.ok) throw new Error('Failed to fetch knowledge item');
      return res.json() as Promise<KnowledgeItem>;
    },
  });
}

export function useListRisks() {
  return useQuery({
    queryKey: getListRisksQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/risks');
      if (!res.ok) throw new Error('Failed to fetch risks');
      return res.json() as Promise<Risk[]>;
    },
  });
}

export function useListTransfers() {
  return useQuery({
    queryKey: getListTransfersQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/transfers');
      if (!res.ok) throw new Error('Failed to fetch transfers');
      return res.json() as Promise<Transfer[]>;
    },
  });
}

export function useCreateTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ data }: { data: { title: string; successor: string } }) => {
      const res = await fetch('/api/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Failed to create transfer');
      return res.json() as Promise<Transfer>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListTransfersQueryKey() });
      queryClient.invalidateQueries({ queryKey: getDashboardSummaryQueryKey() });
    },
  });
}

export function useListDocuments() {
  return useQuery({
    queryKey: getListDocumentsQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/documents');
      if (!res.ok) throw new Error('Failed to fetch documents');
      return res.json() as Promise<Document[]>;
    },
  });
}

export function useListActivity() {
  return useQuery({
    queryKey: getListActivityQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/activity');
      if (!res.ok) throw new Error('Failed to fetch activity');
      return res.json() as Promise<Activity[]>;
    },
  });
}

export function useAskAssistant() {
  return useMutation({
    mutationFn: async ({ data }: { data: { question: string } }) => {
      const res = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Failed to ask assistant');
      return res.json() as Promise<{
        answer: string;
        confidence: string;
        sources: string[];
      }>;
    },
  });
}

export function useCreateInterview() {
  return useMutation({
    mutationFn: async ({ data }: { data: { area: string; mode: string } }) => {
      const res = await fetch('/api/interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Failed to create interview');
      return res.json() as Promise<{
        id: string;
        area: string;
        mode: string;
        status: string;
        progress: number;
      }>;
    },
  });
}
