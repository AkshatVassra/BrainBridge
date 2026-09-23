'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  MoreHorizontal,
  Plus,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  LoadingRows,
  PageHeader,
  QueryMessage,
} from '@/components/common';
import { useCreateTransfer, useListTransfers } from '@/hooks/use-api';

export default function TransfersPage() {
  const query = useListTransfers();
  const create = useCreateTransfer();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [successor, setSuccessor] = useState('');
  const [feedback, setFeedback] = useState('');

  const transfers = query.data ?? [];

  const submit = () => {
    create.mutate(
      { data: { title, successor } },
      {
        onSuccess: () => {
          setOpen(false);
          setTitle('');
          setSuccessor('');
          setFeedback('Transfer plan created.');
        },
        onError: () => setFeedback('Could not create the transfer plan. Try again.'),
      }
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Capability handoffs"
        title="Move expertise before it moves on."
        description="Transfer plans make succession concrete: a person, a sequence of tasks, and evidence that the next person is ready."
        action={
          <Button data-testid="button-open-transfer-modal" onClick={() => setOpen(true)}>
            <Plus size={16} /> New transfer plan
          </Button>
        }
      />

      {feedback && (
        <div className="mb-5 flex items-center justify-between rounded-lg bg-[hsl(var(--primary)/.1)] px-4 py-3 text-sm text-[hsl(var(--primary))]">
          <span>{feedback}</span>
          <button
            aria-label="Dismiss feedback"
            data-testid="button-dismiss-transfer-feedback"
            onClick={() => setFeedback('')}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {query.isLoading ? (
        <LoadingRows count={4} />
      ) : query.isError ? (
        <QueryMessage error onRetry={() => query.refetch()} />
      ) : transfers.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {transfers.map((transfer) => (
            <article
              key={transfer.id}
              data-testid={`card-transfer-${transfer.id}`}
              className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 transition hover:shadow-[0_10px_30px_hsl(210_24%_17%/.06)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Badge tone={transfer.status.toLowerCase().includes('active') ? 'teal' : 'gold'}>
                    {transfer.status}
                  </Badge>
                  <h2 className="mt-3 text-base font-bold">{transfer.title}</h2>
                </div>
                <button
                  aria-label={`More actions for ${transfer.title}`}
                  data-testid={`button-more-transfer-${transfer.id}`}
                  className="rounded-lg p-1.5 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
                >
                  <MoreHorizontal size={17} />
                </button>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[hsl(var(--muted)/.6)] p-3">
                  <div className="text-[hsl(var(--muted-foreground))]">Owner</div>
                  <div className="mt-1 font-semibold">{transfer.owner}</div>
                </div>
                <div className="rounded-lg bg-[hsl(var(--muted)/.6)] p-3">
                  <div className="text-[hsl(var(--muted-foreground))]">Successor</div>
                  <div className="mt-1 font-semibold">{transfer.successor}</div>
                </div>
              </div>
              <div className="mt-5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">Readiness</span>
                  <span className="font-mono text-[hsl(var(--primary))]">{transfer.progress}%</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[hsl(var(--muted))]">
                  <div
                    className="h-full rounded-full bg-[hsl(var(--primary))]"
                    style={{ width: `${transfer.progress}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-[hsl(var(--muted-foreground))]">
                  <span>
                    {transfer.completedTasks} of {transfer.taskCount} tasks complete
                  </span>
                  <span>Due {transfer.due}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <QueryMessage />
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-dialog-title"
          className="fixed inset-0 z-50 grid place-items-center bg-[hsl(210_24%_17%/.42)] p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-2xl animate-rise">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                  New plan
                </div>
                <h2 id="transfer-dialog-title" className="mt-2 text-xl font-bold">
                  Set up a handoff
                </h2>
              </div>
              <button
                aria-label="Close transfer dialog"
                data-testid="button-close-transfer-modal"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
              >
                <X size={18} />
              </button>
            </div>
            <label className="mt-7 block text-xs font-bold" htmlFor="transfer-title">
              What capability is moving?
            </label>
            <input
              id="transfer-title"
              data-testid="input-transfer-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Release rollback protocol"
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
            />
            <label className="mt-5 block text-xs font-bold" htmlFor="transfer-successor">
              Who is the successor?
            </label>
            <input
              id="transfer-successor"
              data-testid="input-transfer-successor"
              value={successor}
              onChange={(event) => setSuccessor(event.target.value)}
              placeholder="Name or team"
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
            />
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="ghost"
                data-testid="button-cancel-transfer"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                data-testid="button-submit-transfer"
                disabled={!title.trim() || !successor.trim() || create.isPending}
                onClick={submit}
              >
                {create.isPending ? 'Creating…' : 'Create plan'} <ArrowRight size={15} />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
