'use client';

import React, { useState } from 'react';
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
import { useAskAssistant } from '@/hooks/use-api';

export default function AssistantPage() {
  const ask = useAskAssistant();
  const [question, setQuestion] = useState('');
  const [recent, setRecent] = useState<string[]>([]);

  const submit = () => {
    if (!question.trim()) return;
    ask.mutate(
      { data: { question } },
      {
        onSuccess: () => {
          setRecent((current) => [question, ...current].slice(0, 3));
          setQuestion('');
        },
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
        <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]">
              <Sparkles size={19} />
            </div>
            <div>
              <h2 className="font-bold">Grounded assistant</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                Answers only from your approved memory.
              </p>
            </div>
          </div>

          {ask.data ? (
            <div className="mt-8 rounded-xl bg-[hsl(var(--muted)/.7)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--primary))]">
                  Answer
                </span>
                <Badge tone="teal">
                  <ShieldCheck size={12} /> {ask.data.confidence}
                </Badge>
              </div>
              <p data-testid="text-assistant-answer" className="mt-4 text-base leading-7">
                {ask.data.answer}
              </p>
              <div className="mt-6 border-t border-[hsl(var(--border))] pt-4">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Link2 size={14} className="text-[hsl(var(--primary))]" /> Sources
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ask.data.sources.map((source, index) => (
                    <button
                      key={`${source}-${index}`}
                      data-testid={`button-source-${index}`}
                      className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-left text-xs font-semibold transition hover:border-[hsl(var(--primary)/.5)]"
                    >
                      {source}
                    </button>
                  ))}
                </div>
              </div>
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
                onClick={submit}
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
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(210_24%_17%)] p-6 text-[hsl(42_32%_95%)]">
            <div className="font-mono text-[10px] uppercase tracking-[.15em] text-[hsl(166_42%_65%)]">
              How it works
            </div>
            <div className="mt-5 space-y-5">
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
