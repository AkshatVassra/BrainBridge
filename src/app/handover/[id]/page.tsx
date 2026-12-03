'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  Clock3,
  Download,
  FileText,
  Printer,
} from 'lucide-react';
import { Badge, Button, LoadingRows, QueryMessage } from '@/components/common';
import { useHandover } from '@/hooks/use-api';

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="flex items-baseline gap-3 border-b border-[hsl(var(--border))] pb-2 text-lg font-bold tracking-[-.02em]">
        <span className="font-mono text-xs text-[hsl(var(--primary))]">{String(n).padStart(2, '0')}</span>
        {title}
      </h2>
      <div className="mt-3 text-sm leading-7">{children}</div>
    </section>
  );
}

function Items({ items, numbered, empty = 'None recorded.' }: { items: string[]; numbered?: boolean; empty?: string }) {
  if (!items.length) return <p className="text-[hsl(var(--muted-foreground))]">{empty}</p>;
  const Tag = numbered ? 'ol' : 'ul';
  return (
    <Tag className={`${numbered ? 'list-decimal' : 'list-disc'} space-y-1.5 pl-5 marker:text-[hsl(var(--primary))]`}>
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </Tag>
  );
}

export default function HandoverPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const query = useHandover(id);
  const h = query.data;

  if (query.isLoading) return <LoadingRows count={6} />;
  if (query.isError || !h) return <QueryMessage error label={query.error?.message} onRetry={() => query.refetch()} />;

  const verified = h.status === 'Verified';

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={h.knowledgeId ? `/knowledge/${h.knowledgeId}` : '/knowledge'}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
        >
          <ArrowLeft size={16} /> Back to knowledge item
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" data-testid="button-handover-print" onClick={() => window.print()}>
            <Printer size={15} /> Download PDF
          </Button>
          <a
            href={`/api/handover/${h.id}/docx`}
            data-testid="link-handover-docx"
            className="gradient-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-[hsl(var(--primary-foreground))] shadow-[0_12px_28px_-12px_hsl(var(--primary)/.9)] transition hover:brightness-[1.07]"
          >
            <Download size={15} /> Download Word
          </a>
        </div>
      </div>

      <article className="print-doc card-pop mx-auto max-w-4xl rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-12">
        <header className="border-b border-[hsl(var(--border))] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.16em] text-[hsl(var(--primary))]">
              <FileText size={14} /> Knowledge transfer document
            </div>
            <Badge tone={verified ? 'teal' : 'gold'}>
              {verified ? <BadgeCheck size={12} /> : <Clock3 size={12} />}
              {verified ? `Verified by ${h.verifiedBy}` : 'Draft · awaiting reviewer verification'}
            </Badge>
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-[-.05em] sm:text-4xl">{h.title}</h1>
          <dl className="mt-6 grid gap-4 text-xs sm:grid-cols-4">
            {[
              ['Expert', `${h.expert.name} · ${h.expert.team}`],
              ['Area', `${h.area} · ${h.type}`],
              ['Coverage', `${h.coverage}%`],
              ['Generated', h.generatedAt],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="font-mono text-[10px] uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))]">{label}</dt>
                <dd className="mt-1 font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </header>

        <Section n={1} title="Overview">
          <p>{h.summary}</p>
        </Section>
        <Section n={2} title="Step-by-step procedure">
          <Items items={h.steps} numbered />
        </Section>
        <Section n={3} title="Exceptions and edge cases">
          <Items items={h.exceptions} />
        </Section>
        <div className="grid gap-x-10 sm:grid-cols-2">
          <Section n={4} title="People and escalation">
            <Items items={h.contacts} />
          </Section>
          <Section n={5} title="Systems and tools">
            <Items items={h.tools} />
          </Section>
        </div>
        <Section n={6} title="Successor readiness checklist">
          <ul className="space-y-2">
            {h.readiness.map((x) => (
              <li key={x} className="flex gap-3">
                <span className="mt-1.5 size-3.5 shrink-0 rounded border-2 border-[hsl(var(--primary)/.6)]" />
                {x}
              </li>
            ))}
          </ul>
        </Section>
        <Section n={7} title="Open knowledge gaps">
          <Items items={h.gaps} empty="No gaps detected. All interview areas were covered." />
        </Section>
        <Section n={8} title="Continuity context">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-[hsl(var(--muted)/.6)] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))]">Area risk</div>
              {h.risk ? (
                <>
                  <div className="mt-1 font-bold">
                    {h.risk.level} · {h.risk.score}/100
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[hsl(var(--muted-foreground))]">{h.risk.reasons[0]}</p>
                </>
              ) : (
                <div className="mt-1 text-xs">Not assessed</div>
              )}
            </div>
            <div className="rounded-xl bg-[hsl(var(--muted)/.6)] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))]">Transfer plan</div>
              {h.transfer ? (
                <>
                  <div className="mt-1 font-bold">
                    {h.transfer.successor} · {h.transfer.status}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[hsl(var(--muted-foreground))]">
                    {h.transfer.title} · {h.transfer.progress}% complete · due {h.transfer.due}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs">
                  No successor yet.{' '}
                  <Link href="/transfers" className="no-print font-bold text-[hsl(var(--primary))]">
                    Plan a transfer
                  </Link>
                </p>
              )}
            </div>
          </div>
        </Section>

        <Section n={9} title="Appendix · interview transcript">
          <div className="space-y-4">
            {h.transcript.map((t, n) => (
              <div key={n}>
                <div className="font-semibold">
                  Q{n + 1}. {t.question}
                </div>
                <p className="mt-1 text-[hsl(var(--muted-foreground))]">{t.answer}</p>
              </div>
            ))}
          </div>
        </Section>

        <footer className="mt-10 border-t border-[hsl(var(--border))] pt-4 font-mono text-[10px] uppercase tracking-[.12em] text-[hsl(var(--muted-foreground))]">
          Captured in {h.mode} mode by {h.provider} · Generated by BrainBridge
        </footer>
      </article>
    </div>
  );
}
