'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  LifeBuoy,
  Network,
} from 'lucide-react';
import {
  Badge,
  LoadingRows,
  PageHeader,
  QueryMessage,
} from '@/components/common';
import { useListRisks } from '@/hooks/use-api';
import { cn } from '@/lib/utils';

export default function RiskPage() {
  const query = useListRisks();
  const risks = query.data ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const current = risks.find((risk) => risk.id === selected) ?? risks[0];

  return (
    <div>
      <PageHeader
        eyebrow="Continuity radar"
        title="See where knowledge could break."
        description="Risk is explainable here: concentration, documentation gaps, stale context, and backup readiness are shown separately so leaders can act."
        action={
          <Link
            href="/transfers"
            data-testid="link-create-mitigation"
            className="gradient-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-[hsl(var(--primary-foreground))] shadow-[0_12px_28px_-12px_hsl(var(--primary)/.9)] transition hover:brightness-[1.07]"
          >
            <Network size={16} /> Plan a transfer
          </Link>
        }
      />

      {query.isLoading ? (
        <LoadingRows count={5} />
      ) : query.isError ? (
        <QueryMessage error onRetry={() => query.refetch()} />
      ) : risks.length ? (
        <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
          <section className="space-y-3">
            {risks.map((risk) => (
              <button
                data-testid={`button-select-risk-${risk.id}`}
                key={risk.id}
                onClick={() => setSelected(risk.id)}
                className={cn(
                  'card-hover w-full rounded-2xl border p-5 text-left transition',
                  current?.id === risk.id
                    ? 'border-[hsl(var(--primary)/.55)] bg-[hsl(var(--primary)/.06)] shadow-[0_18px_40px_-22px_hsl(var(--primary)/.55)]'
                    : 'card-pop border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted)/.45)]'
                )}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={cn(
                      'grid size-10 shrink-0 place-items-center rounded-xl',
                      risk.level.toLowerCase().includes('critical')
                        ? 'bg-[hsl(var(--destructive)/.1)] text-[hsl(var(--destructive))]'
                        : risk.level.toLowerCase().includes('high')
                        ? 'bg-[hsl(var(--accent)/.2)] text-[hsl(35_48%_32%)] dark:text-[hsl(40_90%_68%)]'
                        : 'bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]'
                    )}
                  >
                    <AlertTriangle size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="truncate text-sm font-bold">{risk.title}</h2>
                      <Badge
                        tone={
                          risk.level.toLowerCase().includes('critical')
                            ? 'red'
                            : risk.level.toLowerCase().includes('high')
                            ? 'gold'
                            : 'teal'
                        }
                      >
                        {risk.level}
                      </Badge>
                    </div>
                    <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                      {risk.area} · owner {risk.owner}
                    </div>
                    <p className="mt-3 text-sm leading-5 text-[hsl(var(--muted-foreground))]">
                      {risk.summary}
                    </p>
                  </div>
                  <div className="hidden text-right sm:block">
                    <div className="font-mono text-xl font-bold">{risk.score}</div>
                    <div className="font-mono text-[9px] uppercase tracking-wide text-[hsl(var(--muted-foreground))]">
                      score
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </section>

          {current && (
            <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[.15em] text-[hsl(var(--primary))]">
                    Factor breakdown
                  </div>
                  <h2 className="mt-2 text-xl font-bold">{current.title}</h2>
                </div>
                <div className="grid size-16 place-items-center rounded-full border-[6px] border-[hsl(var(--destructive)/.25)] font-mono text-lg font-bold text-[hsl(var(--destructive))]">
                  {current.score}
                </div>
              </div>
              <p className="mt-5 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
                {current.summary}
              </p>
              <ul className="mt-4 space-y-1.5 text-xs leading-5">
                {current.reasons.map((r) => (
                  <li key={r} className="flex gap-2"><span className="text-[hsl(var(--primary))]">&bull;</span>{r}</li>
                ))}
              </ul>
              <p className="mt-3 text-[11px] text-[hsl(var(--muted-foreground))]">
                {current.itemCount} items · experts: {current.experts.join(', ')}. Score = 30% concentration + 20% documentation gap + 20% staleness + 30% missing backup.
              </p>
              <div className="mt-7 space-y-5">
                {Object.entries(current.factors).map(([factor, value]) => (
                  <div key={factor}>
                    <div className="mb-2 flex justify-between text-xs font-semibold capitalize">
                      <span>{factor}</span>
                      <span
                        className={cn(
                          'font-mono',
                          value > 70
                            ? 'text-[hsl(var(--destructive))]'
                            : 'text-[hsl(var(--muted-foreground))]'
                        )}
                      >
                        {value}/100
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[hsl(var(--muted))]">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${value}%`,
                          backgroundImage:
                            value > 70
                              ? 'linear-gradient(90deg, hsl(var(--destructive)), hsl(14 80% 55%))'
                              : value > 45
                              ? 'linear-gradient(90deg, hsl(38 91% 55%), hsl(28 88% 56%))'
                              : 'linear-gradient(90deg, hsl(var(--primary)), hsl(172 58% 43%))',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-8 rounded-xl bg-[hsl(var(--muted)/.65)] p-4">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <LifeBuoy size={15} className="text-[hsl(var(--primary))]" /> Recommended next move
                </div>
                <p className="mt-2 text-sm leading-5 text-[hsl(var(--muted-foreground))]">
                  Pair {current.owner} with a successor and capture the exception paths before the
                  next review window.
                </p>
                <Link
                  href="/transfers"
                  data-testid="link-mitigate-risk"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[hsl(var(--primary))]"
                >
                  Create transfer plan <ArrowRight size={13} />
                </Link>
              </div>
            </section>
          )}
        </div>
      ) : (
        <QueryMessage />
      )}
    </div>
  );
}
