'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Link2,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  PageHeader,
} from '@/components/common';
import { useAskAssistant, useListKnowledge, type AskResult } from '@/hooks/use-api';

export default function AssistantPage() {
  const ask = useAskAssistant();
  const [question, setQuestion] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [thread, setThread] = useState<({ question: string } & AskResult)[]>([]);

  const verified = useListKnowledge({ status: 'Verified' });
  const suggestions = useMemo(
    () =>
      (verified.data ?? []).slice(0, 4).map((item, i) =>
        [`How does ${item.title} work?`, `Who owns ${item.title}?`, `What are the exceptions in ${item.title}?`, `Walk me through ${item.title}.`][i % 4]
      ),
    [verified.data]
  );

  const submit = (override?: string) => {
    const asked = (override ?? question).trim();
    if (!asked || ask.isPending) return;
    setQuestion(asked);
    ask.mutate(
      { data: { question: asked } },
      {
        onSuccess: (result) => {
          setRecent((current) => [asked, ...current].slice(0, 3));
          setThread((current) => [
            { question: asked, ...result },
            ...current,
          ]);
          setQuestion('');
          setError('');
        },
        onError: (e) => setError(e.message),
      }
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Evidence-grounded answers"
        title="Ask the organization."
        description="BrainBridge answers from approved knowledge, shows its confidence, and leaves the evidence trail visible."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <section className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="gradient-primary grid size-11 place-items-center rounded-xl text-[hsl(var(--primary-foreground))] shadow-[0_12px_26px_-12px_hsl(var(--primary)/.9)]">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="font-bold">Grounded assistant</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                Answers only from your approved memory.
              </p>
            </div>
          </div>

          {error && <div className="mt-6 rounded-lg bg-[hsl(var(--destructive)/.1)] px-4 py-3 text-sm text-[hsl(var(--destructive))]">{error}</div>}
          {thread.length ? (
            <div className="mt-8 space-y-4">
              {thread.map((item, threadIndex) => (
                <div key={`${item.question}-${threadIndex}`} className="rounded-xl bg-[hsl(var(--muted)/.7)] p-5">
                  <div className="text-xs font-semibold text-[hsl(var(--muted-foreground))]">{item.question}</div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                      Answer
                    </span>
                    <Badge tone={item.citations.length ? 'teal' : 'gold'}>
                      <ShieldCheck size={12} /> {item.confidence}
                    </Badge>
                  </div>
                  <p data-testid={threadIndex === 0 ? 'text-assistant-answer' : undefined} className="mt-4 whitespace-pre-line text-base leading-7">
                    {item.answer}
                  </p>
                  {item.citationsHidden ? (
                    <p data-testid={threadIndex === 0 ? 'text-citations-hidden' : undefined} className="mt-6 border-t border-[hsl(var(--border))] pt-4 text-xs text-[hsl(var(--muted-foreground))]">
                      Citations are turned off in workspace settings.
                    </p>
                  ) : (
                  <div className="mt-6 border-t border-[hsl(var(--border))] pt-4">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Link2 size={14} className="text-[hsl(var(--primary))]" /> Sources
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.citations.map((c) => (
                        <Link
                          href={`/knowledge/${c.id}`}
                          key={c.id}
                          data-testid={`button-source-${c.n - 1}`}
                          className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-left text-xs font-semibold transition hover:border-[hsl(var(--primary)/.5)]"
                        >
                          [{c.n}] {c.title}
                          <span className="block font-normal text-[hsl(var(--muted-foreground))]">
                            {c.owner} · verified {c.verifiedAt}
                          </span>
                        </Link>
                      ))}
                      {item.sources.slice(item.citations.length).map((doc) => (
                        <Link
                          href="/documents"
                          key={doc}
                          className="rounded-lg border border-dashed border-[hsl(var(--border))] px-3 py-2 text-xs"
                        >
                          {doc}
                        </Link>
                      ))}
                      {!item.citations.length && (
                        <span className="text-xs text-[hsl(var(--muted-foreground))]">No verified sources matched.</span>
                      )}
                    </div>
                    <div className="mt-3 font-mono text-[10px] text-[hsl(var(--muted-foreground))]">
                      Retrieval: {item.provider}
                    </div>
                  </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-[hsl(var(--border))] p-10 text-center">
              <MessageSquareText
                size={26}
                className="mx-auto text-[hsl(var(--muted-foreground))]"
              />
              <p className="mt-3 text-sm font-semibold">Your answer will carry its evidence.</p>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Ask about a process, owner, system, or decision.
              </p>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2" aria-label="Suggested questions">
              {suggestions.map((text, i) => (
                <button
                  key={text}
                  type="button"
                  data-testid={`button-suggestion-${i}`}
                  disabled={ask.isPending}
                  onClick={() => submit(text)}
                  className="card-hover rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-1.5 text-xs font-semibold transition hover:border-[hsl(var(--primary)/.5)] hover:text-[hsl(var(--primary))] disabled:opacity-50"
                >
                  <Sparkles size={12} className="mr-1 inline" />
                  {text}
                </button>
              ))}
            </div>
          )}

          <div className="mt-5">
            <label htmlFor="assistant-question" className="sr-only">
              Ask a question
            </label>
            <div className="flex items-end gap-2 rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] p-2 focus-within:ring-2 focus-within:ring-[hsl(var(--ring)/.3)]">
              <textarea
                id="assistant-question"
                aria-label="Ask a question"
                data-testid="textarea-assistant-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    if (question.trim()) submit();
                  }
                }}
                placeholder="Who owns the release rollback protocol?"
                className="min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
              />
              <Button
                aria-label="Send question"
                data-testid="button-send-assistant-question"
                disabled={!question.trim() || ask.isPending}
                onClick={() => submit()}
                className="shrink-0"
              >
                {ask.isPending ? <RefreshCw size={16} className="animate-spin" /> : <Send size={16} />}
              </Button>
            </div>
            {ask.isError && (
              <div className="mt-2 text-xs text-[hsl(var(--destructive))]">
                The assistant could not reach the evidence layer. Try again.
              </div>
            )}
          </div>
        </section>

        <aside className="space-y-5">
          <div className="gradient-ink relative overflow-hidden rounded-2xl border border-[hsl(210_20%_28%)] dark:border-[hsl(var(--border))] p-6 text-[hsl(42_32%_95%)] shadow-[0_26px_54px_-26px_hsl(212_36%_12%/.95)]">
            <span
              className="pointer-events-none absolute -right-14 -top-16 size-44 rounded-full opacity-40 blur-2xl"
              style={{ background: 'radial-gradient(circle, hsl(43 80% 60% / .5), transparent 70%)' }}
              aria-hidden
            />
            <div className="relative font-mono text-[10px] uppercase tracking-[.15em] text-[hsl(166_50%_68%)]">
              How it works
            </div>
            <div className="relative mt-5 space-y-5">
              <div className="flex gap-3">
                <span className="font-mono text-xs text-[hsl(43_66%_63%)]">01</span>
                <p className="text-sm leading-5 text-[hsl(42_20%_78%)]">
                  Retrieves only approved knowledge.
                </p>
              </div>
              <div className="flex gap-3">
                <span className="font-mono text-xs text-[hsl(43_66%_63%)]">02</span>
                <p className="text-sm leading-5 text-[hsl(42_20%_78%)]">
                  Composes an answer with provenance.
                </p>
              </div>
              <div className="flex gap-3">
                <span className="font-mono text-xs text-[hsl(43_66%_63%)]">03</span>
                <p className="text-sm leading-5 text-[hsl(42_20%_78%)]">
                  Shows uncertainty instead of inventing.
                </p>
              </div>
            </div>
          </div>

          {recent.length > 0 && (
            <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
              <div className="text-xs font-bold">Recent questions</div>
              <div className="mt-3 space-y-2">
                {recent.map((item, index) => (
                  <button
                    key={`${item}-${index}`}
                    data-testid={`button-recent-question-${index}`}
                    onClick={() => setQuestion(item)}
                    className="w-full truncate rounded-lg bg-[hsl(var(--muted)/.6)] px-3 py-2 text-left text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
