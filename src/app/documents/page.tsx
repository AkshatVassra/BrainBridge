'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Database,
  FileText,
  FolderOpen,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  LoadingRows,
  PageHeader,
  QueryMessage,
} from '@/components/common';
import { useListDocuments, useUploadDocument } from '@/hooks/use-api';

export default function DocumentsPage() {
  const query = useListDocuments();
  const documents = query.data ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const current = documents.find((doc) => doc.id === selected);
  const upload = useUploadDocument();
  const [uploadMsg, setUploadMsg] = useState('');
  const [uploadArea, setUploadArea] = useState('General');

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    upload.mutate(
      { name: file.name, base64: btoa(binary), sizeBytes: file.size, area: uploadArea },
      {
        onSuccess: (doc) =>
          setUploadMsg(
            doc.status === 'Indexed'
              ? `${doc.name} was parsed and indexed.`
              : `${doc.name} was stored, but no text could be extracted (scanned or encrypted file?).`
          ),
        onError: (e) => setUploadMsg(e.message),
      }
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Evidence layer"
        title="Source documents."
        description="See which source material is processing, linked, or waiting for attention. Knowledge stays stronger when the trail is visible."
        action={
          <Button
            variant="secondary"
            data-testid="button-add-document"
            onClick={() => setSelected('add')}
          >
            <Plus size={16} /> Add source
          </Button>
        }
      />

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
          {documents.map((doc) => (
            <button
              key={doc.id}
              data-testid={`button-document-${doc.id}`}
              onClick={() => setSelected(doc.id)}
              className="group grid w-full gap-3 border-b border-[hsl(var(--border))] px-5 py-4 text-left transition last:border-0 hover:bg-[hsl(var(--muted)/.5)] md:grid-cols-[1.5fr_.65fr_.7fr_.6fr_auto] md:items-center md:gap-4"
            >
              <div className="flex items-center gap-3">
                <div className="grid size-9 place-items-center rounded-lg bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
                  <FileText size={17} />
                </div>
                <div>
                  <div className="text-sm font-bold">{doc.name}</div>
                  <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                    {doc.size} · updated {doc.updatedAt}
                  </div>
                </div>
              </div>
              <div className="pl-12 text-xs text-[hsl(var(--muted-foreground))] md:pl-0">
                {doc.type}
              </div>
              <div className="pl-12 md:pl-0">
                <Badge
                  tone={
                    doc.status.toLowerCase().includes('fail') ||
                    doc.status.toLowerCase().includes('error')
                      ? 'red'
                      : doc.status.toLowerCase().includes('process')
                      ? 'gold'
                      : 'teal'
                  }
                >
                  {doc.status.toLowerCase().includes('process') && <RefreshCw size={11} />}
                  {doc.status}
                </Badge>
              </div>
              <div className="pl-12 text-xs font-semibold md:pl-0">{doc.linkedItems} items</div>
              <ArrowRight
                size={15}
                className="absolute right-5 text-[hsl(var(--muted-foreground))] transition group-hover:translate-x-1 md:static"
              />
            </button>
          ))}
        </div>
      ) : (
        <QueryMessage />
      )}

      {selected && selected !== 'add' && current && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-[hsl(210_24%_17%/.35)] p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[hsl(var(--card))] p-6 shadow-2xl animate-rise">
            <div className="flex justify-between">
              <div className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
                <FileText size={19} />
              </div>
              <button
                aria-label="Close document details"
                data-testid="button-close-document-details"
                onClick={() => setSelected(null)}
              >
                <X size={18} />
              </button>
            </div>
            <h2 className="mt-5 text-xl font-bold">{current.name}</h2>
            <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
              This source is linked to {current.linkedItems} knowledge items and is currently{' '}
              <strong>{current.status.toLowerCase()}</strong>.
            </p>
            <div className="mt-6 flex gap-2">
              <Button data-testid="button-open-document" onClick={() => setSelected(null)}>
                <FolderOpen size={15} /> Open source
              </Button>
              <Button
                variant="secondary"
                data-testid="button-close-document"
                onClick={() => setSelected(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {selected === 'add' && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-[hsl(210_24%_17%/.35)] p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[hsl(var(--card))] p-6 shadow-2xl">
            <div className="flex justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                  Source intake
                </div>
                <h2 className="mt-2 text-xl font-bold">Connect a document</h2>
              </div>
              <button
                aria-label="Close add document"
                data-testid="button-close-add-document"
                onClick={() => setSelected(null)}
              >
                <X size={18} />
              </button>
            </div>
            <label className="mt-6 block text-xs font-bold" htmlFor="upload-area">Knowledge area</label>
            <input
              id="upload-area"
              value={uploadArea}
              onChange={(e) => setUploadArea(e.target.value)}
              className="mt-2 h-10 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm"
            />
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
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </label>
            {uploadMsg && <p className="mt-3 text-xs text-[hsl(var(--primary))]">{uploadMsg}</p>}
            <Button
              variant="secondary"
              className="mt-5 w-full"
              data-testid="button-close-source-intake"
              onClick={() => setSelected(null)}
            >
              Done
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
