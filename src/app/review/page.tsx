'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  LoadingRows,
  PageHeader,
  QueryMessage,
} from '@/components/common';
import { useListKnowledge } from '@/hooks/use-api';

export default function ReviewPage() {
  const query = useListKnowledge({ status: 'Review' });
  const items = query.data ?? [];
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  return (
    <div>
      <PageHeader
        eyebrow="Human-in-the-loop"
        title="Review the signal."
        description="AI can gather context. People decide what becomes trusted organizational memory."
        action={
          <div className="flex items-center gap-2">
            <Badge tone="gold">
              <Clock3 size={12} /> {items.length || 4} awaiting review
            </Badge>
          </div>
        }
      />

      {notice && (
        <div className="mb-5 flex items-center justify-between rounded-lg bg-[hsl(var(--primary)/.1)] px-4 py-3 text-sm text-[hsl(var(--primary))]">
          <span>{notice}</span>
          <button
            aria-label="Dismiss notice"
            data-testid="button-dismiss-notice"
            onClick={() => setNotice('')}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {query.isLoading ? (
        <LoadingRows count={4} />
      ) : query.isError ? (
        <QueryMessage error onRetry={() => query.refetch()} />
      ) : items.length ? (
        <div className="space-y-4">
          {items.map((item) => (
            <article
              key={item.id}
              data-testid={`card-review-${item.id}`}
              className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row">
                <div className="flex gap-4">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--accent)/.2)] text-[hsl(35_48%_32%)]">
                    <Sparkles size={19} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="gold">AI draft</Badge>
                      <span className="text-xs text-[hsl(var(--muted-foreground))]">
                        {item.area} · {item.type}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold">{item.title}</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
                      {item.description}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <div className="font-mono text-2xl font-bold text-[hsl(var(--primary))]">
                    {item.coverage}%
                  </div>
                  <div className="text-[10px] uppercase tracking-wide text-[hsl(var(--muted-foreground))]">
                    context coverage
                  </div>
                </div>
              </div>

              {decisions[item.id] ? (
                <div className="mt-5 flex items-center gap-2 rounded-lg bg-[hsl(var(--primary)/.1)] px-3 py-2 text-sm font-semibold text-[hsl(var(--primary))]">
                  <CheckCircle2 size={16} /> {decisions[item.id]} — staged in this review session
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-[hsl(var(--border))] pt-4">
                  <Button
                    data-testid={`button-approve-${item.id}`}
                    onClick={() => {
                      setDecisions((current) => ({ ...current, [item.id]: 'Approved' }));
                      setNotice(
                        'Approval staged locally. Connect the review mutation to commit this trust decision.'
                      );
                    }}
                  >
                    <Check size={15} /> Approve for verification
                  </Button>
                  <Button
                    variant="secondary"
                    data-testid={`button-request-changes-${item.id}`}
                    onClick={() => {
                      setDecisions((current) => ({
                        ...current,
                        [item.id]: 'Changes requested',
                      }));
                      setNotice(
                        'Feedback staged locally. Connect the review mutation to send it to the author.'
                      );
                    }}
                  >
                    <RefreshCw size={15} /> Request changes
                  </Button>
                  <Button
                    variant="ghost"
                    className="ml-auto"
                    data-testid={`button-review-details-${item.id}`}
                    onClick={() => setNotice(`Showing provenance for ${item.title}`)}
                  >
                    View provenance <ArrowRight size={14} />
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <QueryMessage label="No items in the review queue." />
      )}
    </div>
  );
}
