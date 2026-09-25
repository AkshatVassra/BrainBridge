'use client';

import React, { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Filter,
  Plus,
  Search,
} from 'lucide-react';
import {
  Badge,
  LoadingRows,
  PageHeader,
  QueryMessage,
} from '@/components/common';
import { useListKnowledge } from '@/hooks/use-api';

export default function KnowledgePage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const deferredSearch = useDeferredValue(search);

  const params = useMemo(
    () => ({
      query: deferredSearch.trim() || undefined,
      status: status === 'All' ? undefined : (status as any),
    }),
    [deferredSearch, status]
  );

  const knowledgeQuery = useListKnowledge(params);
  const items = knowledgeQuery.data ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Repository · 218 signals"
        title="Knowledge, with a trail."
        description="Search the organization’s reusable memory. Every item carries its owner, source, verification state, and next review date."
        action={
          <Link
            href="/interview"
            data-testid="link-capture-knowledge"
            className="inline-flex items-center gap-2 rounded-lg bg-[hsl(var(--primary))] px-4 py-2.5 text-sm font-bold text-[hsl(var(--primary-foreground))]"
          >
            <Plus size={16} /> Capture knowledge
          </Link>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))]"
            size={17}
          />
          <input
            aria-label="Search knowledge"
            data-testid="input-search-knowledge"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search titles, people, areas, or terms..."
            className="h-10 w-full rounded-lg bg-[hsl(var(--muted)/.65)] pl-10 pr-3 text-sm outline-none placeholder:text-[hsl(var(--muted-foreground))] focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={15} className="ml-1 text-[hsl(var(--muted-foreground))]" />
          <select
            aria-label="Filter knowledge status"
            data-testid="select-knowledge-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-10 rounded-lg bg-[hsl(var(--muted)/.65)] px-3 text-sm font-semibold outline-none"
          >
            <option>All</option>
            <option>Verified</option>
            <option>Review</option>
            <option>Draft</option>
            <option>Outdated</option>
          </select>
        </div>
      </div>

      {knowledgeQuery.isLoading ? (
        <LoadingRows count={6} />
      ) : knowledgeQuery.isError ? (
        <QueryMessage error onRetry={() => knowledgeQuery.refetch()} />
      ) : items.length ? (
        <div className="overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="hidden grid-cols-[1.5fr_.75fr_.75fr_.65fr_auto] gap-4 border-b border-[hsl(var(--border))] px-5 py-3 font-mono text-[10px] font-bold uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))] md:grid">
            <span>Knowledge item</span>
            <span>Owner</span>
            <span>State</span>
            <span>Coverage</span>
            <span />
          </div>
          {items.map((item) => (
            <Link
              href={`/knowledge/${item.id}`}
              key={item.id}
              data-testid={`row-knowledge-${item.id}`}
              className="group cv-auto grid gap-3 border-b border-[hsl(var(--border))] px-5 py-4 transition last:border-0 hover:bg-[hsl(var(--muted)/.48)] md:grid-cols-[1.5fr_.75fr_.75fr_.65fr_auto] md:items-center md:gap-4"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
                  <BookOpen size={15} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{item.title}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                    <span>{item.area}</span>
                    <span>·</span>
                    <span>{item.type}</span>
                  </div>
                </div>
              </div>
              <div className="pl-11 text-xs font-semibold text-[hsl(var(--muted-foreground))] md:pl-0">
                {item.owner}
              </div>
              <div className="pl-11 md:pl-0">
                <Badge
                  tone={
                    item.status === 'Verified'
                      ? 'teal'
                      : item.status === 'Review'
                      ? 'gold'
                      : item.status === 'Outdated'
                      ? 'red'
                      : 'neutral'
                  }
                >
                  {item.status === 'Verified' && <BadgeCheck size={12} />}
                  {item.status}
                </Badge>
              </div>
              <div className="pl-11 md:pl-0">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-16 rounded-full bg-[hsl(var(--muted))]">
                    <div
                      className="h-full rounded-full bg-[hsl(var(--primary))]"
                      style={{ width: `${item.coverage}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px]">{item.coverage}%</span>
                </div>
              </div>
              <ArrowRight
                size={16}
                className="absolute right-5 text-[hsl(var(--muted-foreground))] transition group-hover:translate-x-1 md:static"
              />
            </Link>
          ))}
        </div>
      ) : (
        <QueryMessage />
      )}
    </div>
  );
}
