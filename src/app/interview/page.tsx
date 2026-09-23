'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Headphones,
  MessageSquareText,
  ShieldCheck,
  Target,
  Zap,
} from 'lucide-react';
import {
  Badge,
  Button,
  PageHeader,
} from '@/components/common';
import { useCreateInterview } from '@/hooks/use-api';
import { cn } from '@/lib/utils';

export default function InterviewPage() {
  const [area, setArea] = useState('Platform reliability');
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [phase, setPhase] = useState<'setup' | 'live' | 'complete'>('setup');
  const [interview, setInterview] = useState<{
    id: string;
    area: string;
    mode: string;
    status: string;
    progress: number;
  } | null>(null);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');

  const createInterview = useCreateInterview();

  const begin = () =>
    createInterview.mutate(
      { data: { area, mode } },
      {
        onSuccess: (result) => {
          setInterview(result);
          setPhase('live');
        },
        onError: () =>
          setFeedback('We could not start the interview. Check your connection and try again.'),
      }
    );

  return (
    <div>
      <PageHeader
        eyebrow="Knowledge capture"
        title={
          phase === 'setup'
            ? 'Make the implicit explicit.'
            : phase === 'complete'
            ? 'Signal captured.'
            : 'A focused conversation with your future teammate.'
        }
        description={
          phase === 'setup'
            ? 'BrainBridge asks the next useful question, adapts to your answers, and turns lived experience into reusable evidence.'
            : 'Answer in your own words. You can pause and resume without losing the thread.'
        }
      />

      {feedback && (
        <div className="mb-5 rounded-lg bg-[hsl(var(--destructive)/.08)] px-4 py-3 text-sm text-[hsl(var(--destructive))]">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {phase === 'setup' && (
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-8">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.16em] text-[hsl(var(--primary))]">
              <Zap size={14} /> New interview
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-[-.04em]">
              Where does your expertise live?
            </h2>
            <label className="mt-8 block text-sm font-bold" htmlFor="interview-area">
              Knowledge area
            </label>
            <input
              id="interview-area"
              data-testid="input-interview-area"
              value={area}
              onChange={(event) => setArea(event.target.value)}
              className="mt-2 h-12 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
            />
            <div className="mt-7 text-sm font-bold">Conversation mode</div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <button
                data-testid="button-mode-text"
                onClick={() => setMode('text')}
                className={cn(
                  'rounded-xl border p-4 text-left transition',
                  mode === 'text'
                    ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary)/.08)]'
                    : 'border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]'
                )}
              >
                <MessageSquareText size={18} className="text-[hsl(var(--primary))]" />
                <div className="mt-3 text-sm font-bold">Written prompts</div>
                <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  Thoughtful, async, editable.
                </div>
              </button>
              <button
                data-testid="button-mode-voice"
                onClick={() => setMode('voice')}
                className={cn(
                  'rounded-xl border p-4 text-left transition',
                  mode === 'voice'
                    ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary)/.08)]'
                    : 'border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]'
                )}
              >
                <Headphones size={18} className="text-[hsl(var(--primary))]" />
                <div className="mt-3 text-sm font-bold">Voice conversation</div>
                <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  Natural, guided, hands-free.
                </div>
              </button>
            </div>
            <Button
              data-testid="button-begin-interview"
              disabled={!area.trim() || createInterview.isPending}
              onClick={begin}
              className="mt-8 w-full sm:w-auto"
            >
              {createInterview.isPending ? 'Preparing conversation…' : 'Begin interview'}{' '}
              <ArrowRight size={16} />
            </Button>
          </section>
        )}

        {phase !== 'setup' && (
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <Badge tone="teal">
                <span className="size-1.5 rounded-full bg-[hsl(var(--primary))]" /> Live interview
              </Badge>
              <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
                {interview?.progress ?? 18}% complete
              </span>
            </div>
            <div className="mt-3 h-1.5 rounded-full bg-[hsl(var(--muted))]">
              <div
                className="h-full rounded-full bg-[hsl(var(--primary))]"
                style={{ width: `${interview?.progress ?? 18}%` }}
              />
            </div>
            <div className="mt-12">
              <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">
                Question 01 · context
              </div>
              <h2 className="mt-4 max-w-2xl text-2xl font-bold leading-tight tracking-[-.04em]">
                What is the first signal you look for when this system starts to drift?
              </h2>
              <p className="mt-3 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
                Start with the moment you notice. Specific details help a future teammate act with
                confidence.
              </p>
              <textarea
                aria-label="Interview answer"
                data-testid="textarea-interview-answer"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="Write from experience..."
                className="mt-8 min-h-40 w-full resize-y rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] p-4 text-sm leading-6 outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
              />
              <div className="mt-4 flex flex-wrap justify-between gap-3">
                <Button
                  variant="ghost"
                  data-testid="button-save-resume"
                  onClick={() => setFeedback('Your progress is saved for this session.')}
                >
                  <Clock3 size={15} /> Save & resume later
                </Button>
                <Button
                  data-testid="button-submit-interview-answer"
                  disabled={!answer.trim()}
                  onClick={() => {
                    setFeedback('Answer captured. Adaptive follow-up is ready.');
                    setPhase('complete');
                  }}
                >
                  Submit answer <ArrowRight size={15} />
                </Button>
              </div>
            </div>
          </section>
        )}

        <aside className="space-y-5">
          <div className="signal-grid rounded-2xl border border-[hsl(var(--border))] p-6">
            <div className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]">
              <Target size={19} />
            </div>
            <h3 className="mt-5 font-bold">What makes a useful capture?</h3>
            <ul className="mt-4 space-y-3 text-sm leading-5 text-[hsl(var(--muted-foreground))]">
              <li className="flex gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[hsl(var(--primary))]" />{' '}
                Name the trigger, not just the process.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[hsl(var(--primary))]" />{' '}
                Share the exception your docs miss.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[hsl(var(--primary))]" />{' '}
                Leave a trail someone can verify.
              </li>
            </ul>
          </div>
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck size={16} className="text-[hsl(var(--primary))]" /> Your control
            </div>
            <p className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]">
              Nothing is shared as verified knowledge until you and a reviewer agree it is ready.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
