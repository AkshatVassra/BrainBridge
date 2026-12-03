'use client';

import React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Clock3,
  Copy,
  FileText,
  History,
  Link2,
  Paperclip,
  RotateCcw,
  Send,
  Archive,
} from 'lucide-react';
import {
  Badge,
  Button,
  LoadingRows,
  QueryMessage,
} from '@/components/common';
import {
  useGetKnowledge,
  useListDocuments,
  useReviewKnowledge,
  useSession,
  useUpdateDocument,
} from '@/hooks/use-api';

const REVIEWER_ROLES = ['Reviewer', 'Manager', 'Admin'];

export default function KnowledgeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? '';
  const query = useGetKnowledge(id);
  const item = query.data;
  const session = useSession();
  const docs = useListDocuments();
  const review = useReviewKnowledge();
  const attach = useUpdateDocument();
  const [attachId, setAttachId] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [error, setError] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  const user = session.data?.user;
  const isReviewer = !!user && REVIEWER_ROLES.includes(user.role);
  const isOwner = !!user && !!item && user.id === item.ownerId;
  const linkedDocIds = new Set(item?.documents?.map((d) => d.id) ?? []);
  const attachable = (docs.data ?? []).filter((d) => !linkedDocIds.has(d.id));

  const decide = (decision: string, label: string) => {
    if (!item) return;
    setNotice('');
    setError('');
    review.mutate(
      { id: item.id, decision },
      {
        onSuccess: (res) => setNotice(`${label}. Status is now ${res?.status ?? 'updated'}.`),
        onError: (e) => setError(e.message),
      }
    );
  };

  const onAttach = () => {
    if (!item || !attachId) return;
    setNotice('');
    setError('');
    attach.mutate(
      { id: attachId, link: item.id },
      {
        onSuccess: () => {
          setNotice('Document attached as evidence.');
          setAttachId('');
        },
        onError: (e) => setError(e.message),
      }
    );
  };

  return (
    <div>
      {query.isLoading ? (
        <LoadingRows count={4} />
      ) : query.isError ? (
        <QueryMessage error onRetry={() => query.refetch()} />
      ) : item ? (
        <>
          <button
            data-testid="button-back-knowledge"
            onClick={() => router.push('/knowledge')}
            className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
          >
            <ArrowLeft size={16} /> All knowledge
          </button>
          <div className="grid gap-6 xl:grid-cols-[1fr_330px]">
            <main>
              <div className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={item.status === 'Verified' ? 'teal' : item.status === 'Rejected' || item.status === 'Archived' ? 'neutral' : 'gold'}>
                    {item.status === 'Verified' ? <BadgeCheck size={12} /> : <Clock3 size={12} />}
                    {item.status}
                  </Badge>
                  <span className="font-mono text-[10px] uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))]">
                    {item.type} · {item.area}
                  </span>
                </div>
                <h1 className="mt-5 max-w-3xl text-3xl font-bold tracking-[-.05em] sm:text-4xl">
                  {item.title}
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-[hsl(var(--muted-foreground))]">
                  {item.description}
                </p>
                <div className="mt-6 rounded-xl bg-[hsl(var(--muted)/.65)] p-4">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                    Playbook context
                  </div>
                  <p className="mt-2 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
                    Type {item.type}. Source {item.source || 'Interview capture'}. Next review {item.reviewDate}.
                    {item.confidentiality === 'Restricted' ? ' Restricted: visible to owner, reviewers, managers and admins only.' : ''}
                  </p>
                </div>
                {([['Steps', item.steps], ['Exceptions & edge cases', item.exceptions], ['People & escalation', item.contacts], ['Open gaps', item.gaps]] as [string, string[]][]).map(
                  ([label, list]) =>
                    list.length ? (
                      <div key={label} className="mt-5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">{label}</div>
                        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-6">
                          {list.map((x) => <li key={x}>{x}</li>)}
                        </ol>
                      </div>
                    ) : null
                )}
                {item.reviewNote && (
                  <div className="mt-5 rounded-lg bg-[hsl(var(--accent)/.15)] p-3 text-xs">Reviewer note: {item.reviewNote}</div>
                )}
                <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[hsl(var(--border))] pt-5">
                  <div className="grid size-8 place-items-center rounded-full bg-[hsl(var(--foreground))] text-xs font-bold text-[hsl(var(--background))]">
                    {item.owner
                      .split(' ')
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2)}
                  </div>
                  <div>
                    <div className="text-xs font-bold">{item.owner}</div>
                    <div className="text-[11px] text-[hsl(var(--muted-foreground))]">
                      Knowledge owner
                    </div>
                  </div>
                  <span className="mx-1 text-[hsl(var(--border))]">·</span>
                  <span className="text-xs text-[hsl(var(--muted-foreground))]">
                    Updated {item.updatedAt}
                  </span>
                </div>
              </div>

              <div className="card-pop mt-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
                <div className="flex items-center gap-2">
                  <History size={17} className="text-[hsl(var(--primary))]" />
                  <h2 className="font-bold">Provenance & history</h2>
                </div>
                <div className="mt-6 space-y-0">
                  <div className="flex gap-4">
                    <div className="relative flex flex-col items-center">
                      <span className="z-10 grid size-7 place-items-center rounded-full bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]">
                        <Check size={13} />
                      </span>
                      <span className="h-14 w-px bg-[hsl(var(--border))]" />
                    </div>
                    <div className="pb-7">
                      <div className="text-sm font-bold">{item.verifiedBy ? `Verified by ${item.verifiedBy}` : `Status: ${item.status}`}</div>
                      <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                        {item.verifiedAt
                          ? `Confirmed ${item.verifiedAt}`
                          : 'Awaiting human verification'}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="relative flex flex-col items-center">
                      <span className="z-10 grid size-7 place-items-center rounded-full border-2 border-[hsl(var(--primary)/.4)] bg-[hsl(var(--card))] text-[hsl(var(--primary))]">
                        <FileText size={13} />
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-bold">Source connected</div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                        <Link2 size={13} /> {item.source || 'Interview capture'}
                      </div>
                      <div className="mt-3 space-y-1 text-xs text-[hsl(var(--muted-foreground))]">
                        {item.versions.map((v) => (
                          <div key={v.version}>v{v.version} · {v.editedBy} · {v.at}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card-pop mt-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6" data-testid="section-evidence">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Paperclip size={17} className="text-[hsl(var(--primary))]" />
                    <h2 className="font-bold">Evidence</h2>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">
                    {item.documents?.length ?? 0} linked
                  </span>
                </div>
                {item.documents?.length ? (
                  <ul className="mt-4 divide-y divide-[hsl(var(--border))] rounded-xl border border-[hsl(var(--border))]">
                    {item.documents.map((d) => (
                      <li key={d.id}>
                        <Link
                          href="/documents"
                          data-testid={`link-evidence-${d.id}`}
                          className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-[hsl(var(--muted)/.5)]"
                        >
                          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                            <FileText size={15} className="shrink-0 text-[hsl(var(--primary))]" />
                            <span className="truncate">{d.name}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-xs text-[hsl(var(--muted-foreground))]">{d.type}</span>
                            <Badge tone={d.status.toLowerCase().includes('fail') ? 'red' : 'teal'}>{d.status}</Badge>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">
                    No source documents attached yet. Evidence makes verification faster and answers more trustworthy.
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <label htmlFor="attach-document" className="sr-only">Attach a document</label>
                  <select
                    id="attach-document"
                    data-testid="select-attach-document"
                    value={attachId}
                    onChange={(e) => setAttachId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm text-[hsl(var(--foreground))]"
                  >
                    <option value="">
                      {docs.isLoading ? 'Loading documents...' : attachable.length ? 'Attach a document...' : 'No unlinked documents'}
                    </option>
                    {attachable.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    data-testid="button-attach-document"
                    disabled={!attachId || attach.isPending}
                    onClick={onAttach}
                  >
                    <Link2 size={14} /> {attach.isPending ? 'Attaching...' : 'Attach'}
                  </Button>
                </div>
              </div>
            </main>

            <aside className="space-y-5">
              <div className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">
                    Coverage
                  </span>
                  <span className="font-mono text-lg font-bold text-[hsl(var(--primary))]">
                    {item.coverage}%
                  </span>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-[hsl(var(--muted))]">
                  <div
                    className="gradient-primary h-full rounded-full"
                    style={{ width: `${item.coverage}%` }}
                  />
                </div>
                <p className="mt-3 text-xs leading-5 text-[hsl(var(--muted-foreground))]">
                  Coverage measures how much context is reusable without the original expert present.
                </p>
              </div>

              <div className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
                <div className="flex items-center gap-2 font-bold">
                  <Clock3 size={16} className="text-[hsl(var(--accent-foreground))]" /> Next review
                </div>
                <div className="mt-3 text-xl font-bold">{item.reviewDate}</div>
                <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  Owners get a reminder 14 days before this date.
                </p>
              </div>

              {item.sourceInterviewId && (
                <Link
                  href={`/handover/${item.sourceInterviewId}`}
                  data-testid="link-knowledge-handover"
                  className="gradient-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-[hsl(var(--primary-foreground))] shadow-[0_12px_28px_-12px_hsl(var(--primary)/.9)] transition hover:brightness-[1.07]"
                >
                  <FileText size={15} /> Handover document
                </Link>
              )}
              <Button
                variant="secondary"
                className="w-full"
                data-testid="button-copy-knowledge"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  });
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Link copied' : 'Copy item link'}
              </Button>
              {(item.status === 'Draft' || item.status === 'Outdated') && (isOwner || isReviewer) && (
                <Button
                  className="w-full"
                  data-testid="button-submit-review"
                  disabled={review.isPending}
                  onClick={() => decide('submit', 'Submitted for review')}
                >
                  <Send size={15} /> {review.isPending ? 'Working...' : 'Submit for review'}
                </Button>
              )}
              {item.status === 'Review' && (
                <Button
                  className="w-full"
                  data-testid="button-open-review-from-item"
                  onClick={() => router.push('/review')}
                >
                  Open review queue
                </Button>
              )}
              {item.status === 'Verified' && isReviewer && (
                <Button
                  variant="secondary"
                  className="w-full"
                  data-testid="button-mark-outdated"
                  disabled={review.isPending}
                  onClick={() => decide('mark_outdated', 'Marked outdated')}
                >
                  <Clock3 size={15} /> Mark outdated
                </Button>
              )}
              {(item.status === 'Archived' || item.status === 'Rejected') && isReviewer && (
                <Button
                  variant="secondary"
                  className="w-full"
                  data-testid="button-restore-knowledge"
                  disabled={review.isPending}
                  onClick={() => decide('restore', 'Restored')}
                >
                  <RotateCcw size={15} /> Restore
                </Button>
              )}
              <Button
                variant="ghost"
                className="w-full"
                data-testid="button-plan-transfer-from-item"
                onClick={() => router.push('/transfers')}
              >
                Plan a transfer
              </Button>
              {item.status !== 'Archived' && isReviewer && (
                <Button
                  variant="ghost"
                  className="w-full text-[hsl(var(--destructive))]"
                  data-testid="button-archive-knowledge"
                  disabled={review.isPending}
                  onClick={() => {
                    if (window.confirm(`Archive "${item.title}"? It will be hidden from the assistant until restored.`)) {
                      decide('archive', 'Archived');
                    }
                  }}
                >
                  <Archive size={15} /> Archive
                </Button>
              )}
              {notice && (
                <p className="rounded-lg bg-[hsl(var(--primary)/.08)] p-3 text-xs text-[hsl(var(--primary))]" role="status" data-testid="text-item-notice">
                  {notice}
                </p>
              )}
              {error && (
                <p className="rounded-lg bg-[hsl(var(--destructive)/.08)] p-3 text-xs text-[hsl(var(--destructive))]" role="alert" data-testid="text-item-error">
                  {error}
                </p>
              )}
            </aside>
          </div>
        </>
      ) : (
        <QueryMessage label="Knowledge item not found" />
      )}
    </div>
  );
}
