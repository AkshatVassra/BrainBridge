'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Database, FileText, Link2, Plus, RefreshCw, Search, Trash2, Unlink, X } from 'lucide-react';
import { Badge, Button, LoadingRows, PageHeader, QueryMessage } from '@/components/common';
import {
  useDeleteDocument,
  useDocument,
  useListDocuments,
  useListKnowledge,
  useSession,
  useUpdateDocument,
  useUploadDocument,
} from '@/hooks/use-api';

const inputCls =
  'h-10 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm text-[hsl(var(--foreground))] outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.4)]';
const eyebrow = 'font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]';

function statusTone(status: string): 'red' | 'gold' | 'teal' {
  const s = status.toLowerCase();
  if (s.includes('fail') || s.includes('error')) return 'red';
  if (s.includes('process')) return 'gold';
  return 'teal';
}

function DocumentDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useDocument(id);
  const doc = query.data;
  const session = useSession();
  const knowledge = useListKnowledge();
  const update = useUpdateDocument();
  const remove = useDeleteDocument();
  const [linkTarget, setLinkTarget] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const user = session.data?.user;
  const canDelete =
    !!doc && !!user && (doc.uploadedById === user.id || user.role === 'Admin' || user.role === 'Manager');
  const linkedIds = new Set(doc?.linked.map((l) => l.id) ?? []);
  const options = (knowledge.data ?? []).filter((k) => !linkedIds.has(k.id));

  const run = (data: { link?: string; unlink?: string }, ok: string) => {
    setError('');
    setMessage('');
    update.mutate(
      { id, ...data },
      {
        onSuccess: () => {
          setMessage(ok);
          setLinkTarget('');
        },
        onError: (e) => setError(e.message),
      }
    );
  };

  const onDelete = () => {
    if (!doc) return;
    if (!window.confirm(`Delete "${doc.name}"? Its text will no longer be available to the assistant.`)) return;
    setError('');
    remove.mutate(id, { onSuccess: onClose, onError: (e) => setError(e.message) });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Document details"
      className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.35)] p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-2xl animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[hsl(var(--border))] p-6">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
              <FileText size={19} />
            </div>
            <div>
              <div className={eyebrow}>Source document</div>
              <h2 className="mt-1 break-all text-xl font-bold">{doc?.name ?? 'Loading...'}</h2>
            </div>
          </div>
          <button
            aria-label="Close document details"
            data-testid="button-close-document-details"
            onClick={onClose}
            className="rounded-lg p-1 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {query.isLoading ? (
            <LoadingRows count={3} />
          ) : query.isError || !doc ? (
            <QueryMessage error label={query.error?.message} onRetry={() => query.refetch()} />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(
                  [
                    ['Type', doc.type],
                    ['Size', doc.size],
                    ['Uploaded by', doc.uploadedBy || 'Unknown'],
                    ['Words', (doc.words ?? 0).toLocaleString()],
                    ['Area', doc.area || 'General'],
                  ] as [string, string][]
                ).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-[hsl(var(--muted)/.6)] p-3">
                    <dt className={eyebrow}>{k}</dt>
                    <dd className="mt-1 truncate text-sm font-semibold">{v}</dd>
                  </div>
                ))}
                <div className="rounded-xl bg-[hsl(var(--muted)/.6)] p-3">
                  <dt className={eyebrow}>Status</dt>
                  <dd className="mt-1">
                    <Badge tone={statusTone(doc.status)}>{doc.status}</Badge>
                  </dd>
                </div>
              </dl>

              <div className="mt-6">
                <div className={eyebrow}>Extracted text</div>
                {doc.text?.trim() ? (
                  <>
                    <div
                      data-testid="text-document-content"
                      className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-4 text-sm leading-6"
                    >
                      {doc.text}
                    </div>
                    {doc.truncated && (
                      <p className="mt-2 text-xs text-[hsl(var(--muted-foreground))]">
                        Preview truncated. The full text is indexed for the assistant.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-2 rounded-xl bg-[hsl(var(--destructive)/.08)] p-3 text-xs text-[hsl(var(--destructive))]">
                    {doc.status.toLowerCase().includes('fail')
                      ? 'Text extraction failed. The file may be scanned or encrypted. Upload a text-based version to make it searchable.'
                      : 'No text was extracted from this document.'}
                  </p>
                )}
              </div>

              <div className="mt-6">
                <div className={eyebrow}>Linked knowledge</div>
                {doc.linked.length ? (
                  <ul className="mt-2 divide-y divide-[hsl(var(--border))] rounded-xl border border-[hsl(var(--border))]">
                    {doc.linked.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <Link
                          href={`/knowledge/${l.id}`}
                          data-testid={`link-linked-knowledge-${l.id}`}
                          className="min-w-0 truncate text-sm font-semibold text-[hsl(var(--primary))] hover:underline"
                        >
                          {l.title}
                        </Link>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge>{l.status}</Badge>
                          <Button
                            variant="ghost"
                            className="px-2 py-1.5 text-xs"
                            data-testid={`button-unlink-${l.id}`}
                            disabled={update.isPending}
                            onClick={() => run({ unlink: l.id }, `Unlinked from ${l.title}.`)}
                          >
                            <Unlink size={13} /> Unlink
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
                    Not linked to any knowledge item yet.
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <label htmlFor="link-knowledge-select" className="sr-only">
                    Link to knowledge item
                  </label>
                  <select
                    id="link-knowledge-select"
                    data-testid="select-link-knowledge"
                    value={linkTarget}
                    onChange={(e) => setLinkTarget(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">
                      {knowledge.isLoading
                        ? 'Loading knowledge...'
                        : options.length
                        ? 'Link to knowledge item...'
                        : 'No other knowledge items'}
                    </option>
                    {options.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.title}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    data-testid="button-link-knowledge"
                    disabled={!linkTarget || update.isPending}
                    onClick={() => run({ link: linkTarget }, 'Linked as evidence.')}
                  >
                    <Link2 size={14} /> {update.isPending ? 'Saving...' : 'Link'}
                  </Button>
                </div>
              </div>
              {message && (
                <p className="mt-3 text-xs text-[hsl(var(--primary))]" role="status">
                  {message}
                </p>
              )}
            </>
          )}
          {error && (
            <p className="mt-3 text-xs text-[hsl(var(--destructive))]" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-between gap-2 border-t border-[hsl(var(--border))] p-4">
          {canDelete ? (
            <Button variant="danger" data-testid="button-delete-document" disabled={remove.isPending} onClick={onDelete}>
              <Trash2 size={14} /> {remove.isPending ? 'Deleting...' : 'Delete'}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="secondary" data-testid="button-close-document" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function DocumentsPage() {
  const query = useListDocuments();
  const knowledge = useListKnowledge();
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const upload = useUploadDocument();
  const [uploadMsg, setUploadMsg] = useState('');
  const [uploadErr, setUploadErr] = useState('');
  const [uploadArea, setUploadArea] = useState('General');
  const [uploadLink, setUploadLink] = useState('');

  const total = query.data?.length ?? 0;
  const documents = useMemo(() => {
    const all = query.data ?? [];
    const q = search.trim().toLowerCase();
    return q
      ? all.filter((d) => d.name.toLowerCase().includes(q) || (d.area || '').toLowerCase().includes(q))
      : all;
  }, [query.data, search]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadMsg('');
    setUploadErr('');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    upload.mutate(
      {
        name: file.name,
        base64: btoa(binary),
        sizeBytes: file.size,
        area: uploadArea,
        knowledgeId: uploadLink || undefined,
      },
      {
        onSuccess: (doc) =>
          setUploadMsg(
            doc.status === 'Indexed'
              ? `${doc.name} was parsed and indexed${uploadLink ? ' and linked as evidence' : ''}.`
              : `${doc.name} was stored, but no text could be extracted (scanned or encrypted file?).`
          ),
        onError: (e) => setUploadErr(e.message),
      }
    );
  };

  const closeAdd = () => {
    setSelected(null);
    setUploadMsg('');
    setUploadErr('');
  };

  return (
    <div>
      <PageHeader
        eyebrow="Evidence layer"
        title="Source documents."
        description="See which source material is processing, linked, or waiting for attention. Knowledge stays stronger when the trail is visible."
        action={
          <Button variant="secondary" data-testid="button-add-document" onClick={() => setSelected('add')}>
            <Plus size={16} /> Add source
          </Button>
        }
      />

      {total > 0 && (
        <div className="relative mb-4 max-w-sm">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))]"
          />
          <label htmlFor="document-search" className="sr-only">
            Search documents
          </label>
          <input
            id="document-search"
            data-testid="input-search-documents"
            placeholder="Search by name or area"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} pl-9`}
          />
        </div>
      )}

      {query.isLoading ? (
        <LoadingRows count={5} />
      ) : query.isError ? (
        <QueryMessage error onRetry={() => query.refetch()} />
      ) : documents.length ? (
        <div className="card-pop overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="hidden grid-cols-[1.5fr_.65fr_.7fr_.6fr_auto] gap-4 border-b border-[hsl(var(--border))] px-5 py-3 font-mono text-[10px] font-bold uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))] md:grid">
            <span>Document</span>
            <span>Type</span>
            <span>Status</span>
            <span>Linked</span>
            <span />
          </div>
          {documents.map((doc) => {
            const linkedCount = doc.linked?.length ?? doc.linkedItems ?? 0;
            return (
              <button
                key={doc.id}
                data-testid={`button-document-${doc.id}`}
                onClick={() => setSelected(doc.id)}
                className="group relative grid w-full gap-3 border-b border-[hsl(var(--border))] px-5 py-4 text-left transition last:border-0 hover:bg-[hsl(var(--muted)/.5)] md:grid-cols-[1.5fr_.65fr_.7fr_.6fr_auto] md:items-center md:gap-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
                    <FileText size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">{doc.name}</div>
                    <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                      {doc.size} · {doc.area || 'General'}
                      {doc.uploadedBy ? ` · by ${doc.uploadedBy}` : ''} · updated {doc.updatedAt}
                    </div>
                  </div>
                </div>
                <div className="pl-12 text-xs text-[hsl(var(--muted-foreground))] md:pl-0">{doc.type}</div>
                <div className="pl-12 md:pl-0">
                  <Badge tone={statusTone(doc.status)}>
                    {doc.status.toLowerCase().includes('process') && <RefreshCw size={11} />}
                    {doc.status}
                  </Badge>
                </div>
                <div className="pl-12 text-xs font-semibold md:pl-0">
                  {linkedCount} {linkedCount === 1 ? 'item' : 'items'}
                </div>
                <ArrowRight
                  size={15}
                  className="absolute right-5 top-5 text-[hsl(var(--muted-foreground))] transition group-hover:translate-x-1 md:static"
                />
              </button>
            );
          })}
        </div>
      ) : total > 0 ? (
        <QueryMessage label={`No documents match "${search}".`} />
      ) : (
        <QueryMessage />
      )}

      {selected && selected !== 'add' && <DocumentDetailDialog id={selected} onClose={() => setSelected(null)} />}

      {selected === 'add' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add a source document"
          className="fixed inset-0 z-50 grid place-items-center bg-[hsl(var(--foreground)/.35)] p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-2xl animate-rise">
            <div className="flex justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                  Source intake
                </div>
                <h2 className="mt-2 text-xl font-bold">Connect a document</h2>
              </div>
              <button aria-label="Close add document" data-testid="button-close-add-document" onClick={closeAdd}>
                <X size={18} />
              </button>
            </div>
            <label className="mt-6 block text-xs font-bold" htmlFor="upload-area">
              Knowledge area
            </label>
            <input
              id="upload-area"
              data-testid="input-upload-area"
              value={uploadArea}
              onChange={(e) => setUploadArea(e.target.value)}
              className={`mt-2 ${inputCls}`}
            />
            <label className="mt-4 block text-xs font-bold" htmlFor="upload-link">
              Link to knowledge item (optional)
            </label>
            <select
              id="upload-link"
              data-testid="select-upload-link"
              value={uploadLink}
              onChange={(e) => setUploadLink(e.target.value)}
              className={`mt-2 ${inputCls}`}
            >
              <option value="">No link</option>
              {(knowledge.data ?? []).map((k) => (
                <option key={k.id} value={k.id}>
                  {k.title}
                </option>
              ))}
            </select>
            <label className="mt-4 block cursor-pointer rounded-xl border-2 border-dashed border-[hsl(var(--border))] p-8 text-center hover:bg-[hsl(var(--muted)/.5)]">
              <Database size={25} className="mx-auto text-[hsl(var(--primary))]" />
              <p className="mt-3 text-sm font-semibold">
                {upload.isPending ? 'Uploading and extracting...' : 'Choose a PDF, DOCX, TXT or MD file'}
              </p>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Text is extracted on the server, scoped to your organization, and indexed for the assistant.
              </p>
              <input
                type="file"
                data-testid="input-upload-document"
                accept=".pdf,.docx,.txt,.md"
                className="sr-only"
                disabled={upload.isPending}
                onChange={(e) => {
                  onFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {uploadMsg && (
              <p className="mt-3 text-xs text-[hsl(var(--primary))]" role="status">
                {uploadMsg}
              </p>
            )}
            {uploadErr && (
              <p className="mt-3 text-xs text-[hsl(var(--destructive))]" role="alert">
                {uploadErr}
              </p>
            )}
            <Button
              variant="secondary"
              className="mt-5 w-full"
              data-testid="button-close-source-intake"
              onClick={closeAdd}
            >
              Done
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
