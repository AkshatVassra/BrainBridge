/**
 * Adaptive text interview engine (deterministic, provider-free).
 *
 * The interview tracks coverage of knowledge "slots". After each answer it
 * detects which slots the answer covered, probes vague answers once, then
 * moves to the most important uncovered slot. A LLM provider can replace
 * `nextQuestion` / `extractKnowledge` behind the same interface without
 * changing the interview business logic.
 */
import type { InterviewRecord } from './store';

export const INTERVIEW_PROVIDER = 'bb-rules-engine v1.0';
const MAX_QUESTIONS = 10;

export const SLOTS = [
  { key: 'overview', label: 'Purpose & trigger', detect: /\b(when|whenever|starts?|trigger|signal|notice|alert|purpose|goal|because)\b/i },
  { key: 'steps', label: 'Step-by-step process', detect: /\b(first|then|next|after|finally|step|run|check|open|click|export|import|confirm)\b/i },
  { key: 'exceptions', label: 'Exceptions & edge cases', detect: /\b(if|unless|except|exception|edge case|workaround|fails?|failure|instead|otherwise)\b/i },
  { key: 'contacts', label: 'People & escalation', detect: /\b(call|ping|escalat\w*|team|lead|manager|owner|on-?call|contact|slack|email)\b/i },
  { key: 'tools', label: 'Systems & tools', detect: /\b(dashboard|tool|system|portal|script|job|database|vault|console|scheduler|api|queue|runbook|sheet)\b/i },
  { key: 'readiness', label: 'Successor readiness', detect: /\b(ready|readiness|successor|prove|evidence|demonstrate|drill|without me|on their own)\b/i },
] as const;

type SlotKey = (typeof SLOTS)[number]['key'];

const QUESTIONS: Record<SlotKey, (topic: string) => string> = {
  overview: (t) => `Let's start with ${t}. What is it for, and what is the first signal that tells you it needs your attention?`,
  steps: (t) => `Walk me through how you actually handle ${t}, step by step, as if a new teammate were watching over your shoulder.`,
  exceptions: () => `Which exception or edge case is missing from the written docs, and how do you handle it in practice?`,
  contacts: () => `Who do you call or escalate to when this goes sideways, and what do they need from you in the first five minutes?`,
  tools: () => `Which systems, dashboards, scripts or documents do you rely on for this — and is there anything only you have access to?`,
  readiness: () => `How would you know a successor is ready to own this without you in the room? Describe the evidence, not a feeling.`,
};

const PROBES: Record<SlotKey, string> = {
  overview: 'Can you be more concrete — what exactly do you see or receive that starts this work?',
  steps: 'That is a little high-level. What is the very first thing you do, and what comes right after it?',
  exceptions: 'Think of the last time this did not go to plan. What happened, and what did you do differently?',
  contacts: 'Can you name the role or team specifically, and how you reach them?',
  tools: 'Which exact tool or document would a newcomer need to open first?',
  readiness: 'What task could a successor perform that would convince you they are ready?',
};

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function openingQuestion(topic: string) {
  return { slot: 'overview' as SlotKey, text: QUESTIONS.overview(topic) };
}

/** Slots the answer satisfied: the asked slot (if substantive) plus any others it clearly mentions. */
export function scoreAnswer(asked: string, text: string): SlotKey[] {
  const covered = new Set<SlotKey>();
  if (wordCount(text) >= 12) covered.add(asked as SlotKey);
  for (const s of SLOTS) {
    const hits = text.match(new RegExp(s.detect.source, 'gi'))?.length ?? 0;
    if (hits >= 2 && wordCount(text) >= 15) covered.add(s.key);
  }
  return [...covered];
}

export function nextQuestion(i: InterviewRecord, asked: string, lastAnswer: string) {
  const assistantTurns = i.messages.filter((m) => m.role === 'assistant').length;
  if (assistantTurns >= MAX_QUESTIONS) return null;
  const probedAlready = i.askedSlots.filter((s) => s === asked).length > 1;
  if (!i.coverage[asked] && !probedAlready && wordCount(lastAnswer) < 12) {
    return { slot: asked as SlotKey, text: PROBES[asked as SlotKey] };
  }
  const next = SLOTS.find((s) => !i.coverage[s.key] && !i.askedSlots.includes(s.key));
  if (!next) return null;
  // Echo a proper noun from mid-sentence (never sentence-initial words like "If" or "Next").
  const echo = Array.from(lastAnswer.matchAll(/(?<![.!?]\s*|^)(?<=\s)([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*)/g))
    .map((m) => m[1])
    .find((w) => w.length > 1 && !/^(I|The|This|That|We|Our|Then|If|Unless|First|Next|Finally)$/.test(w));
  const prefix = echo && next.key !== 'overview' ? `You mentioned ${echo}. ` : '';
  return { slot: next.key, text: prefix + QUESTIONS[next.key](i.topic) };
}

const sentences = (s: string) =>
  s.split(/(?<=[.!?])\s+|\n+|;\s+/).map((x) => x.trim().replace(/^[-*\d.)\s]+/, '')).filter((x) => wordCount(x) >= 3);

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function extractKnowledge(i: InterviewRecord) {
  const bySlot = (slot: string) => i.messages.filter((m) => m.role === 'user' && m.slot === slot).map((m) => m.text).join(' ');
  const all = i.messages.filter((m) => m.role === 'user').map((m) => m.text).join(' ');

  const overview = sentences(bySlot('overview'));
  const steps = sentences(bySlot('steps')).slice(0, 8).map(cap);
  const exceptionSet = new Set([
    ...sentences(bySlot('exceptions')),
    ...sentences(all).filter((s) => /\b(if|unless|except|otherwise)\b/i.test(s) && !steps.includes(cap(s))),
  ]);
  const exceptions = [...exceptionSet].slice(0, 6).map(cap);
  const contacts = sentences(bySlot('contacts')).slice(0, 4).map(cap);
  const tools = sentences(bySlot('tools')).slice(0, 3).map(cap);

  const gaps = SLOTS.filter((s) => !i.coverage[s.key]).map((s) => `${s.label} not yet captured`);
  const coverage = Math.round((SLOTS.filter((s) => i.coverage[s.key]).length / SLOTS.length) * 100);
  const description = (overview.slice(0, 2).join(' ') || sentences(all).slice(0, 2).join(' ') || all).slice(0, 600);

  const type = /\b(decid|chose|trade-?off)\w*/i.test(all) ? 'Decision'
    : exceptions.length >= steps.length && exceptions.length > 1 ? 'Exception'
    : /\b(error|timeout|fail|outage|broken|debug)\w*/i.test(all) ? 'Troubleshooting'
    : 'Workflow';

  // Validation of the structured output.
  const validated = {
    title: cap(i.topic).slice(0, 120),
    type,
    description: description.length >= 20 ? description : `${cap(i.topic)}: ${all}`.slice(0, 600),
    steps: steps.length ? [...steps, ...tools.map((t) => `Tooling: ${t}`)] : tools,
    exceptions,
    contacts,
    gaps,
    coverage,
  };
  return validated;
}
