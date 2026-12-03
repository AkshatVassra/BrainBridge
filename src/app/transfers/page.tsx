'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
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
import {
  useCreateTransfer,
  useListRisks,
  useListTransfers,
  useListUsers,
  useSession,
  useUpdateTransferTask,
  useVerifyTransfer,
} from '@/hooks/use-api';
import { cn } from '@/lib/utils';

export default function TransfersPage() {
  const query = useListTransfers();
  const create = useCreateTransfer();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [successor, setSuccessor] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [area, setArea] = useState('');
  const [feedback, setFeedback] = useState('');
  const [readiness, setReadiness] = useState('');
  const users = useListUsers();
  const risks = useListRisks();
  const session = useSession();
  const updateTask = useUpdateTransferTask();
  const verify = useVerifyTransfer();
  const me = session.data?.user;
  const canPlan = !!me && ['Manager', 'HR', 'Admin'].includes(me.role);
  const canVerify = !!me && ['Reviewer', 'Manager', 'Admin'].includes(me.role);

  const transfers = query.data ?? [];
  const selected = transfers.find((item) => item.id === selectedId) ?? transfers[0];
  const tasks = selected?.tasks ?? [];
  const canWorkTasks = !!selected && !!me && (canPlan || [selected.ownerId, selected.successorId].includes(me.id));
  const orgUsers = users.data ?? [];
  const areas = (risks.data ?? []).map((r) => r.area);

  const cycle = (taskId: string, status: string) => {
    if (!selected) return;
    const next = status === 'Pending' ? 'In Progress' : status === 'In Progress' ? 'Completed' : 'Pending';
    updateTask.mutate(
      { transferId: selected.id, taskId, status: next },
      { onError: (e) => setFeedback(e.message) }
    );
  };

  const submit = () => {
    create.mutate(
      { data: { title, successorId: successor, ownerId: ownerId || undefined, area: area || undefined } },
      {
        onSuccess: (plan) => {
          setOpen(false);
          setTitle('');
          setSuccessor('');
          setSelectedId(plan.id);
          setFeedback(`Transfer plan created with ${plan.taskCount} tasks generated from the ${plan.area} knowledge.`);
        },
        onError: (e) => setFeedback(e.message),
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
          <Button
            data-testid="button-open-transfer-modal"
            disabled={!canPlan}
            title={canPlan ? undefined : 'Only Managers, HR and Admins can plan transfers'}
            onClick={() => setOpen(true)}
          >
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
        <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="grid gap-4 lg:grid-cols-2">
          {transfers.map((transfer) => (
            <article
              key={transfer.id}
              data-testid={`card-transfer-${transfer.id}`}
              onClick={() => setSelectedId(transfer.id)}
              className={cn(
                'card-hover cursor-pointer rounded-2xl border p-5',
                selected?.id === transfer.id
                  ? 'border-[hsl(var(--primary)/.55)] bg-[hsl(var(--primary)/.06)] shadow-[0_18px_40px_-22px_hsl(var(--primary)/.55)]'
                  : 'card-pop border-[hsl(var(--border))] bg-[hsl(var(--card))]'
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Badge tone={transfer.status === 'Verified' ? 'teal' : transfer.status === 'Planned' ? 'neutral' : 'gold'}>
                    {transfer.status}
                  </Badge>
                  <span className="ml-2 text-[11px] text-[hsl(var(--muted-foreground))]">{transfer.area}</span>
                  <h2 className="mt-3 text-base font-bold">{transfer.title}</h2>
                </div>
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
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[hsl(var(--muted))]">
                  <div
                    className="gradient-primary h-full rounded-full transition-all duration-700"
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
          {selected && (
            <aside className="card-pop h-fit rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                Task sequence
              </div>
              <h2 className="mt-2 text-lg font-bold">{selected.title}</h2>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                {selected.owner} → {selected.successor}
              </p>
              <div className="mt-5 space-y-2">
                {tasks.map((task, index) => (
                  <button
                    key={task.id}
                    data-testid={`button-toggle-task-${task.id}`}
                    disabled={!canWorkTasks || selected.status === 'Verified' || updateTask.isPending}
                    onClick={() => cycle(task.id, task.status)}
                    className="flex w-full items-start gap-3 rounded-xl bg-[hsl(var(--muted)/.6)] px-3 py-3 text-left disabled:cursor-not-allowed"
                  >
                    <span className="font-mono text-[10px] text-[hsl(var(--muted-foreground))]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="flex-1 text-sm font-semibold">{task.title}</span>
                    <Badge tone={task.status === 'Completed' ? 'teal' : task.status === 'In Progress' ? 'gold' : 'neutral'}>
                      {task.status}
                    </Badge>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-[hsl(var(--muted-foreground))]">
                {canWorkTasks
                  ? 'Click a task to move it Pending → In Progress → Completed.'
                  : 'Only the owner, the successor, or a manager can update these tasks.'}
              </p>
              {selected.status === 'Verified' ? (
                <div className="mt-5 rounded-xl bg-[hsl(var(--primary)/.1)] p-4 text-sm">
                  <div className="font-bold text-[hsl(var(--primary))]">Successor verified by {selected.verifiedBy}</div>
                  <p className="mt-1 text-xs leading-5">{selected.readinessNote}</p>
                </div>
              ) : selected.status === 'Ready for verification' ? (
                <div className="mt-5 space-y-2 border-t border-[hsl(var(--border))] pt-4">
                  <div className="text-sm font-bold">Verify successor readiness</div>
                  <textarea
                    aria-label="Readiness evidence"
                    data-testid="textarea-readiness"
                    value={readiness}
                    onChange={(e) => setReadiness(e.target.value)}
                    placeholder="What did the successor demonstrate?"
                    className="min-h-20 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] p-3 text-sm"
                  />
                  <Button
                    data-testid="button-verify-transfer"
                    disabled={!canVerify || !readiness.trim() || verify.isPending}
                    onClick={() =>
                      verify.mutate(
                        { id: selected.id, note: readiness },
                        {
                          onSuccess: () => {
                            setReadiness('');
                            setFeedback(`${selected.successor} is verified. The ${selected.area} risk score has been recalculated.`);
                          },
                          onError: (e) => setFeedback(e.message),
                        }
                      )
                    }
                  >
                    Verify readiness
                  </Button>
                  {!canVerify && <p className="text-[11px] text-[hsl(var(--muted-foreground))]">A Reviewer, Manager or Admin must verify.</p>}
                </div>
              ) : null}
            </aside>
          )}
        </div>
      ) : (
        <QueryMessage />
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-dialog-title"
          className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--overlay)/.42)] p-4"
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
            <label className="mt-5 block text-xs font-bold" htmlFor="transfer-area">
              Knowledge area
            </label>
            <select
              id="transfer-area"
              data-testid="input-transfer-area"
              value={area}
              onChange={(event) => setArea(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm"
            >
              <option value="">Select an area</option>
              {areas.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <label className="mt-5 block text-xs font-bold" htmlFor="transfer-owner">
              Current owner <span className="font-normal text-[hsl(var(--muted-foreground))]">(defaults to the area&apos;s top expert)</span>
            </label>
            <select
              id="transfer-owner"
              data-testid="input-transfer-owner"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm"
            >
              <option value="">Auto-detect from risk engine</option>
              {orgUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} · {u.team}</option>
              ))}
            </select>
            <label className="mt-5 block text-xs font-bold" htmlFor="transfer-successor">
              Who is the successor?
            </label>
            <select
              id="transfer-successor"
              data-testid="input-transfer-successor"
              value={successor}
              onChange={(event) => setSuccessor(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm"
            >
              <option value="">Select a person</option>
              {orgUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} · {u.role}</option>
              ))}
            </select>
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
                disabled={!area || !successor || create.isPending}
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
