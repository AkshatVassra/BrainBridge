'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  FileCheck2,
  Gauge,
  Layers3,
  Check,
  Plus,
} from 'lucide-react';
import {
  Badge,
  LoadingRows,
  Metric,
  PageHeader,
  QueryMessage,
} from '@/components/common';
import {
  useGetDashboardSummary,
  useListActivity,
  useListRisks,
  useListTransfers,
  useSession,
} from '@/hooks/use-api';
import { productLoop } from '@/lib/workflow';
import { cn } from '@/lib/utils';

function plural(n: number, one: string, many = `${one}s`) {
  const safe = Number.isFinite(n) ? n : 0;
  return `${safe} ${safe === 1 ? one : many}`;
}

function pct(part?: number, whole?: number) {
  if (!whole || !Number.isFinite(whole) || !Number.isFinite(part ?? NaN)) return 0;
  return Math.max(0, Math.min(100, Math.round(((part ?? 0) / whole) * 100)));
}

function EmptyLine({ text, href, cta, testId }: { text: string; href: string; cta: string; testId: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)/.4)] px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">
      <span>{text}</span>
      <Link href={href} data-testid={testId} className="font-bold text-[hsl(var(--primary))] hover:underline">
        {cta} <ArrowRight className="ml-0.5 inline" size={12} />
      </Link>
    </div>
  );
}

type Onboarding = {
  steps: { key: string; title: string; detail: string; href: string; done: boolean }[];
  completed: number;
  total: number;
  done: boolean;
};

function GettingStarted({ onboarding, orgId }: { onboarding: Onboarding; orgId?: string }) {
  const storageKey = `bb-onboarding-hidden${orgId ? `:${orgId}` : ''}`;
  const [hidden, setHidden] = React.useState(true);
  React.useEffect(() => {
    try {
      setHidden(window.localStorage.getItem(storageKey) === '1');
    } catch {
      setHidden(false);
    }
  }, [storageKey]);

  if (onboarding.done || hidden) return null;
  const total = onboarding.total || onboarding.steps.length;
  const completed = onboarding.completed ?? onboarding.steps.filter((s) => s.done).length;
  const progress = pct(completed, total);
  const nextIndex = onboarding.steps.findIndex((s) => !s.done);

  const hide = () => {
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {}
    setHidden(true);
  };

  return (
    <section
      data-testid="card-onboarding"
      className="card-pop animate-rise mb-7 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--primary))]">
            Getting started
          </div>
          <h2 className="mt-1 font-bold">Set up continuity in {total} steps</h2>
          <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
            {completed} of {total} complete
          </p>
        </div>
        <button
          type="button"
          onClick={hide}
          data-testid="button-hide-onboarding"
          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        >
          Hide
        </button>
      </div>
      <div
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-[hsl(var(--muted))]"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div className="gradient-primary h-full rounded-full transition-all duration-700" style={{ width: `${progress}%` }} />
      </div>
      <ol className="mt-5 grid gap-2 md:grid-cols-2">
        {onboarding.steps.map((step, index) => {
          const isNext = index === nextIndex;
          return (
            <li key={step.key} data-testid={`onboarding-step-${step.key}`}>
              <Link
                href={step.href}
                data-testid={`link-onboarding-${step.key}`}
                className={cn(
                  'group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition',
                  isNext
                    ? 'border-[hsl(var(--primary)/.4)] bg-[hsl(var(--primary-soft))]'
                    : 'border-transparent hover:bg-[hsl(var(--muted)/.6)]'
                )}
              >
                <span
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-full font-mono text-[10px] font-bold',
                    step.done
                      ? 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]'
                      : 'border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]'
                  )}
                >
                  {step.done ? <Check size={13} /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block truncate text-sm font-semibold',
                      step.done && 'text-[hsl(var(--muted-foreground))] line-through'
                    )}
                  >
                    {step.title}
                  </span>
                  <span className="block truncate text-xs text-[hsl(var(--muted-foreground))]">{step.detail}</span>
                </span>
                {isNext ? (
                  <span className="gradient-primary inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[hsl(var(--primary-foreground))]">
                    Next <ArrowRight size={12} />
                  </span>
                ) : (
                  !step.done && (
                    <ArrowRight
                      size={14}
                      className="shrink-0 text-[hsl(var(--muted-foreground))] transition group-hover:translate-x-1"
                    />
                  )
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function DashboardPage() {
  const summaryQuery = useGetDashboardSummary();
  const risksQuery = useListRisks();
  const transfersQuery = useListTransfers();
  const activityQuery = useListActivity();
  const sessionQuery = useSession();

  const summary = summaryQuery.data;
  const risks = risksQuery.data ?? [];
  const transfers = transfersQuery.data ?? [];
  const activity = activityQuery.data ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Organization pulse · Continuity radar"
        title={
          <>
            Keep the <span className="text-gradient">signal</span> moving.
          </>
        }
        description="A clear view of what your organization knows, what is at risk, and where a small nudge will protect continuity."
        action={
          <Link
            href="/interview"
            data-testid="link-start-interview"
            className="gradient-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-[hsl(var(--primary-foreground))] shadow-[0_12px_28px_-12px_hsl(var(--primary)/.9)] transition hover:brightness-[1.07]"
          >
            <Plus size={16} /> Capture knowledge
          </Link>
        }
      />

      <div className="card-pop mb-7 overflow-x-auto rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3">
        <div className="flex min-w-[820px] items-center gap-1">
          {productLoop.map((item, index) => (
            <div key={item.href} className="flex min-w-0 flex-1 items-center">
              <Link
                href={item.href}
                className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 transition hover:bg-[hsl(var(--primary-soft))]"
              >
                <span className="gradient-primary grid size-7 shrink-0 place-items-center rounded-full font-mono text-[10px] font-bold text-[hsl(var(--primary-foreground))] shadow-[0_6px_14px_-8px_hsl(var(--primary)/.9)] transition-transform duration-300 group-hover:scale-110">
                  {item.step}
                </span>
                <span className="truncate text-xs font-bold">{item.title}</span>
              </Link>
              {index < productLoop.length - 1 && (
                <span className="h-px w-6 shrink-0 bg-[hsl(var(--border))]" aria-hidden />
              )}
            </div>
          ))}
        </div>
      </div>

      {summary?.onboarding && !summary.onboarding.done && (
        <GettingStarted onboarding={summary.onboarding} orgId={sessionQuery.data?.org?.id} />
      )}

      {summaryQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[136px] animate-pulse overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]"
            >
              <div className="sheen h-full w-full" />
            </div>
          ))}
        </div>
      ) : summaryQuery.isError ? (
        <QueryMessage error onRetry={() => summaryQuery.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Continuity health"
            value={`${summary?.healthScore ?? 0}`}
            detail="Composite of coverage, freshness and backup readiness"
            icon={Gauge}
            trend={summary?.healthDelta ?? 0}
          />
          <Metric
            label="Knowledge captured"
            value={summary?.items ?? 0}
            detail={`${plural(summary?.areas ?? 0, 'area')} represented`}
            icon={Layers3}
            tone="blue"
          />
          <Metric
            label="Verified signal"
            value={summary?.verified ?? 0}
            detail={summary?.items ? `${pct(summary.verified, summary.items)}% of the repository is trusted` : 'Nothing to verify yet'}
            icon={BadgeCheck}
            tone="gold"
          />
          <Metric
            label="Critical risks"
            value={summary?.criticalRisks ?? 0}
            detail={`${plural(summary?.activeTransfers ?? 0, 'active transfer')} in motion`}
            icon={AlertTriangle}
            tone="red"
          />
        </div>
      )}

      <div className="mt-7 grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
        <section className="card-pop card-hover animate-rise delay-1 overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="flex items-start justify-between border-b border-[hsl(var(--border))] p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-[hsl(var(--primary))]" />
                <h2 className="font-bold">Continuity watchlist</h2>
              </div>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Prioritized by expertise concentration and time-to-recover.
              </p>
            </div>
            <Link
              href="/risk"
              data-testid="link-view-all-risks"
              className="text-xs font-bold text-[hsl(var(--primary))] hover:underline"
            >
              View risk map <ArrowRight className="ml-1 inline" size={13} />
            </Link>
          </div>
          <div className="divide-y divide-[hsl(var(--border))]">
            {risksQuery.isLoading ? (
              <div className="p-5">
                <LoadingRows count={3} />
              </div>
            ) : risksQuery.isError ? (
              <div className="p-5">
                <QueryMessage error onRetry={() => risksQuery.refetch()} />
              </div>
            ) : risks.length ? (
              risks.slice(0, 4).map((risk, index) => (
                <Link
                  href="/risk"
                  data-testid={`row-risk-${risk.id}`}
                  key={risk.id}
                  className="group flex items-center gap-4 px-5 py-4 transition hover:bg-[hsl(var(--muted)/.5)] sm:px-6"
                >
                  <div
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold',
                      risk.level.toLowerCase().includes('critical')
                        ? 'bg-[hsl(var(--destructive)/.11)] text-[hsl(var(--destructive))]'
                        : 'bg-[hsl(var(--accent)/.2)] text-[hsl(var(--foreground))]'
                    )}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{risk.title}</div>
                    <div className="mt-1 truncate text-xs text-[hsl(var(--muted-foreground))]">
                      {risk.area} · {risk.owner}
                    </div>
                  </div>
                  <div className="hidden text-right sm:block">
                    <div className="font-mono text-sm font-bold">{risk.score}</div>
                    <div className="text-[10px] uppercase tracking-wide text-[hsl(var(--muted-foreground))]">
                      risk score
                    </div>
                  </div>
                  <Badge tone={risk.level.toLowerCase().includes('critical') ? 'red' : 'gold'}>
                    {risk.level}
                  </Badge>
                  <ArrowRight
                    size={15}
                    className="text-[hsl(var(--muted-foreground))] transition group-hover:translate-x-1"
                  />
                </Link>
              ))
            ) : (
              <div className="p-5">
                <EmptyLine
                  text="No continuity risks yet. Capture knowledge to start scoring concentration."
                  href="/interview"
                  cta="Capture knowledge"
                  testId="link-empty-risks"
                />
              </div>
            )}
          </div>
        </section>

        <section className="gradient-ink animate-rise delay-2 relative overflow-hidden rounded-2xl border border-[hsl(210_20%_28%)] dark:border-[hsl(var(--border))] p-6 text-[hsl(42_32%_95%)] shadow-[0_26px_54px_-26px_hsl(212_36%_12%/.95)]">
          <span
            className="pointer-events-none absolute -right-16 -top-20 size-52 rounded-full opacity-40 blur-2xl"
            style={{ background: 'radial-gradient(circle, hsl(43 80% 60% / .55), transparent 70%)' }}
            aria-hidden
          />
          <div className="relative flex items-start justify-between">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[.16em] text-[hsl(166_50%_68%)]">
                Review queue
              </div>
              <h2 className="mt-3 text-4xl font-bold tracking-[-.07em]">
                {summary?.reviewCount ?? 0}
              </h2>
              <p className="mt-2 text-sm leading-5 text-[hsl(42_20%_76%)]">
                {(summary?.reviewCount ?? 0) === 1 ? 'draft needs' : 'drafts need'} a human signal before they become reusable.
              </p>
            </div>
            <div className="gradient-primary rounded-xl p-3 shadow-[0_12px_26px_-12px_hsl(var(--primary)/.9)]">
              <FileCheck2 size={20} />
            </div>
          </div>
          <div className="relative mt-8 h-1.5 overflow-hidden rounded-full bg-[hsl(42_32%_95%/.14)]">
            <div
              className="gradient-accent h-full origin-left animate-line rounded-full"
              style={{
                width: `${pct(summary?.verified, summary?.items)}%`,
              }}
            />
          </div>
          <div className="relative mt-2 flex justify-between font-mono text-[10px] text-[hsl(42_20%_66%)]">
            <span>{summary?.verified ?? 0} verified in the repository</span>
            <span>
              {pct(summary?.verified, summary?.items)}%
            </span>
          </div>
          <Link
            href="/review"
            data-testid="link-open-review"
            className="relative mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[hsl(42_32%_95%/.12)] px-3 py-2.5 text-sm font-semibold ring-1 ring-[hsl(42_32%_95%/.14)] transition hover:bg-[hsl(42_32%_95%/.2)]"
          >
            Open review queue <ArrowRight size={15} />
          </Link>
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[.9fr_1.1fr]">
        <section className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">Transfer momentum</h2>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Keep critical capability moving between people.
              </p>
            </div>
            <Link
              href="/transfers"
              data-testid="link-view-transfers"
              className="rounded-lg p-2 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
            >
              <ArrowRight size={16} />
            </Link>
          </div>
          <div className="mt-5 space-y-4">
            {transfersQuery.isLoading ? (
              <LoadingRows count={2} />
            ) : transfersQuery.isError ? (
              <QueryMessage error onRetry={() => transfersQuery.refetch()} />
            ) : transfers.length ? (
              transfers.slice(0, 3).map((transfer) => (
                <div key={transfer.id} data-testid={`row-transfer-${transfer.id}`}>
                  <div className="flex justify-between gap-3 text-xs">
                    <span className="truncate font-semibold">{transfer.title}</span>
                    <span className="font-mono text-[hsl(var(--primary))]">{transfer.progress}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[hsl(var(--muted))]">
                    <div
                      className="gradient-primary h-full rounded-full transition-all duration-700"
                      style={{ width: `${transfer.progress}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <EmptyLine
                text="No transfers yet. Pair an expert with a successor."
                href="/transfers"
                cta="Plan a transfer"
                testId="link-empty-transfers"
              />
            )}
          </div>
        </section>

        <section className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">Recent activity</h2>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Meaningful changes across the memory system.
              </p>
            </div>
            <Link
              href="/admin"
              data-testid="link-view-audit"
              className="text-xs font-bold text-[hsl(var(--primary))]"
            >
              Audit context
            </Link>
          </div>
          <div className="mt-5 space-y-4">
            {activityQuery.isLoading ? (
              <LoadingRows count={3} />
            ) : activityQuery.isError ? (
              <QueryMessage error onRetry={() => activityQuery.refetch()} />
            ) : activity.length ? (
              activity.slice(0, 4).map((item) => (
                <div key={item.id} data-testid={`row-activity-${item.id}`} className="flex gap-3">
                  <div
                    className={cn(
                      'mt-1 size-2 shrink-0 rounded-full',
                      item.tone === 'warning'
                        ? 'bg-[hsl(var(--accent))]'
                        : item.tone === 'success'
                        ? 'bg-[hsl(var(--primary))]'
                        : 'bg-[hsl(var(--info))]'
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{item.title}</div>
                    <div className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">
                      {item.detail}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-[10px] text-[hsl(var(--muted-foreground))]">
                    {item.time}
                  </div>
                </div>
              ))
            ) : (
              <EmptyLine
                text="No activity yet. Your first interview will appear here."
                href="/interview"
                cta="Start an interview"
                testId="link-empty-activity"
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
