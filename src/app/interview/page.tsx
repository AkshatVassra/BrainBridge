'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  Headphones,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
  Wand2,
  ShieldCheck,
  Target,
  Zap,
} from 'lucide-react';
import {
  Badge,
  Button,
  PageHeader,
} from '@/components/common';
import {
  useAnswerInterview,
  useCompleteInterview,
  useCreateInterview,
  useListInterviews,
  useListKnowledge,
  useSession,
  type Interview,
  type KnowledgeItem,
} from '@/hooks/use-api';
import { knowledgeAreas, sampleAnswers } from '@/lib/workflow';
import { useVoice } from '@/hooks/use-voice';
import { cn } from '@/lib/utils';

export default function InterviewPage() {
  const knowledgeQuery = useListKnowledge();
  const interviewsQuery = useListInterviews();
  const areas = useMemo(() => {
    const fromItems = Array.from(new Set((knowledgeQuery.data ?? []).map((item) => item.area)));
    return Array.from(new Set([...fromItems, ...knowledgeAreas]));
  }, [knowledgeQuery.data]);

  const [area, setArea] = useState('Payments platform');
  const [topic, setTopic] = useState('');
  const [mode, setModeState] = useState<'text' | 'voice'>('text');
  const modeTouched = useRef(false);
  const setMode = (next: 'text' | 'voice') => {
    modeTouched.current = true;
    setModeState(next);
  };
  const session = useSession();
  const settings = session.data?.settings;
  const allowResume = settings?.allowResume !== false;
  useEffect(() => {
    const preferred = settings?.defaultInterviewMode;
    if (!modeTouched.current && (preferred === 'text' || preferred === 'voice')) setModeState(preferred);
  }, [settings?.defaultInterviewMode]);
  const [answer, setAnswer] = useState('');
  const [interview, setInterview] = useState<Interview | null>(null);
  const [created, setCreated] = useState<KnowledgeItem | null>(null);
  const [feedback, setFeedback] = useState('');

  const createInterview = useCreateInterview();
  const answerInterview = useAnswerInterview();
  const completeInterview = useCompleteInterview();
  const resumable = (interviewsQuery.data ?? []).filter((i) => i.status === 'In Progress');
  const [interim, setInterim] = useState('');
  const [autoListen, setAutoListen] = useState(true);
  const voiceMode = (interview?.mode ?? mode) === 'voice';
  const voice = useVoice((finalText, interimText) => {
    setAnswer(finalText);
    setInterim(interimText);
  });
  const spokenRef = useRef('');

  const phase: 'setup' | 'live' | 'complete' = !interview ? 'setup' : interview.status === 'Completed' ? 'complete' : 'live';
  const progress = interview?.progress ?? 0;
  const userTurns = interview?.messages.filter((m) => m.role === 'user').length ?? 0;
  const current = interview?.currentQuestion
    ? {
        label: `Question ${String(interview.messages.filter((m) => m.role === 'assistant').length).padStart(2, '0')} · ${
          interview.coverage.find((c) => c.slot === interview.currentQuestion?.slot)?.label ?? 'follow-up'
        }`,
        prompt: interview.currentQuestion.text,
        hint: 'Answer from experience. Specific triggers, steps, exceptions and names make the capture useful.',
      }
    : null;

  // Speak each new question aloud in voice mode, then open the microphone.
  const questionText = interview?.status === 'In Progress' ? interview.currentQuestion?.text ?? '' : '';
  useEffect(() => {
    if (!voiceMode || !questionText || spokenRef.current === questionText) return;
    spokenRef.current = questionText;
    voice.stopListening();
    voice.speak(questionText, () => {
      if (autoListen && voice.supported.listen) voice.startListening('');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceMode, questionText]);

  const begin = () =>
    createInterview.mutate(
      { data: { area, topic: topic.trim() || area, mode } },
      {
        onSuccess: (result) => {
          setInterview(result);
          setCreated(null);
          setAnswer('');
          setFeedback('');
        },
        onError: (e) => setFeedback(e.message),
      }
    );

  const finish = (id: string) => {
    voice.stopListening();
    voice.stopSpeaking();
    return completeInterview.mutate(id, {
      onSuccess: (result) => {
        setInterview(result.interview);
        setCreated(result.knowledge);
        setFeedback('');
      },
      onError: (e) => setFeedback(e.message),
    });
  };

  const submitAnswer = () => {
    if (!interview) return;
    voice.stopListening();
    voice.stopSpeaking();
    setInterim('');
    answerInterview.mutate(
      { id: interview.id, answer: answer.trim() },
      {
        onSuccess: (result) => {
          const before = interview.coverage.filter((c) => c.covered).length;
          setInterview(result);
          setAnswer('');
          if (!result.currentQuestion) {
            finish(result.id);
          } else {
            const newlyCovered = result.coverage.filter((c) => c.covered).length - before;
            setFeedback(
              newlyCovered > 0
                ? `Captured: ${newlyCovered} knowledge area${newlyCovered > 1 ? 's' : ''} covered. The next question targets what is still missing.`
                : 'That answer was brief, so BrainBridge is probing for more detail.'
            );
          }
        },
        onError: (e) => setFeedback(e.message),
      }
    );
  };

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
            : phase === 'complete'
            ? 'This capture is a draft until a reviewer verifies it. Nothing is trusted memory yet.'
            : 'Answer in your own words. You can pause and resume without losing the thread.'
        }
      />

      {feedback && phase !== 'complete' && (
        <div className="mb-5 rounded-lg bg-[hsl(var(--primary)/.08)] px-4 py-3 text-sm text-[hsl(var(--primary))]">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {phase === 'setup' && (
          <section className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-8">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.16em] text-[hsl(var(--primary))]">
              <Zap size={14} /> New interview
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-[-.04em]">
              Where does your expertise live?
            </h2>
            <label className="mt-8 block text-sm font-bold" htmlFor="interview-area">
              Knowledge area
            </label>
            <select
              id="interview-area"
              data-testid="input-interview-area"
              value={area}
              onChange={(event) => setArea(event.target.value)}
              className="mt-2 h-12 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
            >
              {areas.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <label className="mt-6 block text-sm font-bold" htmlFor="interview-topic">
              Topic <span className="font-normal text-[hsl(var(--muted-foreground))]">(what should a successor learn?)</span>
            </label>
            <input
              id="interview-topic"
              data-testid="input-interview-topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="e.g. Gateway failover runbook"
              className="mt-2 h-12 w-full rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
            />
            <div className="mt-7 text-sm font-bold">Conversation mode</div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <button
                data-testid="button-mode-text"
                onClick={() => setMode('text')}
                className={cn(
                  'card-hover rounded-xl border p-4 text-left',
                  mode === 'text'
                    ? 'border-[hsl(var(--primary)/.55)] bg-[hsl(var(--primary)/.07)] shadow-[0_16px_36px_-20px_hsl(var(--primary)/.6)]'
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
                  'card-hover rounded-xl border p-4 text-left',
                  mode === 'voice'
                    ? 'border-[hsl(var(--primary)/.55)] bg-[hsl(var(--primary)/.07)] shadow-[0_16px_36px_-20px_hsl(var(--primary)/.6)]'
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
            {allowResume && resumable.length > 0 && (
              <div className="mt-8 border-t border-[hsl(var(--border))] pt-6">
                <div className="text-sm font-bold">Resume where you left off</div>
                <div className="mt-3 space-y-2">
                  {resumable.map((item) => (
                    <button
                      key={item.id}
                      data-testid={`button-resume-${item.id}`}
                      onClick={() => setInterview(item)}
                      className="card-hover flex w-full items-center justify-between rounded-xl border border-[hsl(var(--border))] p-3 text-left text-sm hover:bg-[hsl(var(--muted))]"
                    >
                      <span>
                        <span className="font-semibold">{item.topic}</span>
                        <span className="ml-2 text-xs text-[hsl(var(--muted-foreground))]">{item.area} · {item.updatedAt}</span>
                      </span>
                      <span className="font-mono text-xs text-[hsl(var(--primary))]">{item.progress}%</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {phase === 'live' && current && (
          <section className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <Badge tone="teal">
                <span className="size-1.5 rounded-full bg-[hsl(var(--primary))]" /> Live interview
              </Badge>
              <span className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
                {progress}% complete
              </span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[hsl(var(--muted))]">
              <div
                className="gradient-primary h-full rounded-full transition-all duration-700"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="mt-12">
              <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">
                {current.label} · {interview?.topic}
              </div>
              <h2 className="mt-4 max-w-2xl text-2xl font-bold leading-tight tracking-[-.04em]">
                {current.prompt}
              </h2>
              <p className="mt-3 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
                {current.hint}
              </p>
              {voiceMode ? (
                <div className="mt-8 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/.45)] p-6">
                  <div className="flex flex-col items-center text-center">
                    <button
                      type="button"
                      data-testid="button-voice-mic"
                      aria-label={voice.listening ? 'Stop listening' : 'Start speaking'}
                      onClick={() => (voice.listening ? voice.stopListening() : voice.startListening(answer))}
                      className={cn(
                        'relative grid size-20 place-items-center rounded-full text-[hsl(var(--primary-foreground))] transition',
                        voice.listening
                          ? 'bg-[hsl(var(--destructive))] shadow-[0_0_0_10px_hsl(var(--destructive)/.15)]'
                          : 'gradient-primary shadow-[0_16px_36px_-14px_hsl(var(--primary)/.9)] hover:brightness-110'
                      )}
                    >
                      {voice.listening && (
                        <span className="absolute inset-0 animate-ping rounded-full bg-[hsl(var(--destructive)/.35)]" />
                      )}
                      {voice.listening ? <MicOff size={28} /> : <Mic size={28} />}
                    </button>
                    <p className="mt-4 text-sm font-semibold">
                      {voice.speaking
                        ? 'BrainBridge is asking...'
                        : voice.listening
                        ? 'Listening. Speak naturally, then press Submit.'
                        : 'Tap the microphone to answer by voice'}
                    </p>
                    {interim && (
                      <p className="mt-2 max-w-xl text-sm italic text-[hsl(var(--muted-foreground))]">{interim}</p>
                    )}
                    {(voice.error || !voice.supported.listen) && (
                      <p className="mt-2 text-xs text-[hsl(var(--destructive))]">
                        {voice.error || 'Speech recognition needs Chrome or Edge. You can still type your answer.'}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button variant="ghost" data-testid="button-voice-repeat" onClick={() => voice.speak(current.prompt)}>
                        <Volume2 size={15} /> Repeat question
                      </Button>
                      <Button
                        variant="ghost"
                        data-testid="button-voice-clear"
                        onClick={() => {
                          setAnswer('');
                          setInterim('');
                          if (voice.listening) voice.startListening('');
                        }}
                      >
                        <RotateCcw size={15} /> Clear
                      </Button>
                      <Button
                        variant="ghost"
                        data-testid="button-voice-sample"
                        onClick={() => {
                          voice.stopListening();
                          setInterim('');
                          setAnswer(sampleAnswers[interview?.currentQuestion?.slot ?? 'overview'] ?? sampleAnswers.overview);
                        }}
                      >
                        <Wand2 size={15} /> Use sample answer
                      </Button>
                      <label className="flex items-center gap-2 px-2 text-xs text-[hsl(var(--muted-foreground))]">
                        <input type="checkbox" checked={autoListen} onChange={(e) => setAutoListen(e.target.checked)} />
                        Auto-listen after each question
                      </label>
                    </div>
                  </div>
                </div>
              ) : null}
              <textarea
                aria-label="Interview answer"
                data-testid="textarea-interview-answer"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && answer.trim() && !answerInterview.isPending) submitAnswer();
                }}
                placeholder={voiceMode ? 'Your spoken answer appears here. You can edit it before submitting.' : 'Write from experience...'}
                className="mt-8 min-h-40 w-full resize-y rounded-xl border border-[hsl(var(--input))] bg-[hsl(var(--background))] p-4 text-sm leading-6 outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/.3)]"
              />
              {(answerInterview.isError || completeInterview.isError) && (
                <div role="alert" data-testid="text-interview-error" className="mt-3 rounded-lg bg-[hsl(var(--destructive)/.1)] px-3 py-2 text-sm text-[hsl(var(--destructive))]">
                  {(answerInterview.error ?? completeInterview.error)?.message}
                </div>
              )}
              <div className="mt-4 flex flex-wrap justify-between gap-3">
                {allowResume ? (
                <Button
                  variant="ghost"
                  data-testid="button-save-resume"
                  onClick={() => {
                    setInterview(null);
                    setFeedback('Progress saved on the server. Resume it any time from this page.');
                  }}
                >
                  <Clock3 size={15} /> Save & resume later
                </Button>
                ) : (
                  <span />
                )}
                <div className="flex flex-wrap gap-2">
                  {userTurns > 0 && (
                    <Button
                      variant="secondary"
                      data-testid="button-finish-interview"
                      disabled={completeInterview.isPending}
                      onClick={() => interview && finish(interview.id)}
                    >
                      Finish now
                    </Button>
                  )}
                  <Button
                    data-testid="button-submit-interview-answer"
                    disabled={!answer.trim() || answerInterview.isPending}
                    onClick={submitAnswer}
                  >
                    {answerInterview.isPending ? 'Thinking...' : 'Submit answer'} <ArrowRight size={15} />
                  </Button>
                </div>
              </div>
            </div>
          </section>
        )}

        {phase === 'complete' && (
          <section className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 sm:p-8">
            <Badge tone="gold">Draft captured</Badge>
            <h2 className="mt-4 text-2xl font-bold tracking-[-.04em]">
              &ldquo;{created?.title ?? interview?.topic}&rdquo; is waiting for review
            </h2>
            <p className="mt-3 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
              BrainBridge extracted structured knowledge from {userTurns} answers ({created?.coverage ?? progress}% coverage). A reviewer
              still has to approve it before it becomes verified organizational memory.
            </p>
            {created && (
              <div className="mt-6 space-y-4 rounded-xl bg-[hsl(var(--muted)/.65)] p-4 text-sm">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">Summary · {created.type}</div>
                  <p className="mt-1 leading-6">{created.description}</p>
                </div>
                {([['Steps', created.steps], ['Exceptions', created.exceptions], ['Contacts', created.contacts]] as [string, string[]][]).map(([label, list]) =>
                  list.length ? (
                    <div key={label}>
                      <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">{label}</div>
                      <ul className="mt-1 list-disc space-y-1 pl-5 leading-6">
                        {list.map((x) => <li key={x}>{x}</li>)}
                      </ul>
                    </div>
                  ) : null
                )}
                {created.gaps.length > 0 && (
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[.14em] text-[hsl(var(--destructive))]">Detected gaps</div>
                    <ul className="mt-1 list-disc space-y-1 pl-5 leading-6 text-[hsl(var(--muted-foreground))]">
                      {created.gaps.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-2">
              {interview && (
                <Link
                  href={`/handover/${interview.id}`}
                  data-testid="link-open-handover"
                  className="gradient-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-[hsl(var(--primary-foreground))] shadow-[0_12px_28px_-12px_hsl(var(--primary)/.9)] transition hover:brightness-[1.07]"
                >
                  <FileText size={15} /> Open handover document
                </Link>
              )}
              <Link
                href="/review"
                data-testid="link-send-to-review"
                className="inline-flex items-center gap-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-2.5 text-sm font-bold transition hover:bg-[hsl(var(--muted))]"
              >
                Open review queue <ArrowRight size={15} />
              </Link>
              <Button
                variant="secondary"
                data-testid="button-start-another-interview"
                onClick={() => {
                  setAnswer('');
                  setInterview(null);
                  setCreated(null);
                }}
              >
                Capture another area
              </Button>
            </div>
          </section>
        )}

        <aside className="space-y-5">
          <div className="card-pop signal-grid rounded-2xl border border-[hsl(var(--border))] p-6">
            <div className="gradient-primary grid size-11 place-items-center rounded-xl text-[hsl(var(--primary-foreground))] shadow-[0_12px_26px_-12px_hsl(var(--primary)/.9)]">
              <Target size={20} />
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
