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
  { key: 'lessons', label: 'Lessons & pitfalls', detect: /\b(mistake|lesson|learned|learnt|pitfall|avoid|advice|wish|hard way|never|always)\b/i },
] as const;

type SlotKey = (typeof SLOTS)[number]['key'];

// Several phrasings per topic so consecutive interviews do not feel scripted.
const QUESTIONS: Record<SlotKey, ((topic: string) => string)[]> = {
  overview: [
    (t) => `Let's start with ${t}. What is it for, and what is the first signal that tells you it needs your attention?`,
    (t) => `In your own words, what does ${t} do for the business, and what usually kicks off your work on it?`,
    (t) => `Imagine explaining ${t} to someone on their first day. Why does it matter, and how do you know when something is wrong?`,
  ],
  steps: [
    (t) => `Walk me through how you actually handle ${t}, step by step, as if a new teammate were watching over your shoulder.`,
    () => `Think about the last time you did this. What did you do first, what came next, and how did you know you were done?`,
    (t) => `If you had to write a checklist for ${t}, what would the steps be, in order?`,
  ],
  exceptions: [
    () => `Which exception or edge case is missing from the written docs, and how do you handle it in practice?`,
    () => `What goes wrong most often, and what is your workaround when it does?`,
    () => `Is there a situation where the normal process does not apply? What do you do instead?`,
  ],
  contacts: [
    () => `Who do you call or escalate to when this goes sideways, and what do they need from you in the first five minutes?`,
    () => `Which people or teams does this depend on, and how do you reach them when it is urgent?`,
    () => `If you were unavailable tomorrow, who would someone need to talk to, and about what?`,
  ],
  tools: [
    () => `Which systems, dashboards, scripts or documents do you rely on for this, and is there anything only you have access to?`,
    () => `What tools do you open when you work on this? Are any passwords, scripts or bookmarks only on your machine?`,
    () => `Where does the information live: which dashboards, repositories, spreadsheets or runbooks?`,
  ],
  readiness: [
    () => `How would you know a successor is ready to own this without you in the room? Describe the evidence, not a feeling.`,
    () => `What task should a successor perform on their own before you would trust them with this?`,
    () => `What would a successor need to demonstrate for you to hand this over with confidence?`,
  ],
  lessons: [
    () => `What is the most common mistake a newcomer makes here, and how can they avoid it?`,
    () => `What did you learn the hard way about this that you wish someone had told you?`,
    () => `If you could leave one piece of advice for whoever takes this over, what would it be?`,
  ],
};

const PROBES: Record<SlotKey, string[]> = {
  overview: ['Can you be more concrete? What exactly do you see or receive that starts this work?', 'Could you give a real example of when this needed your attention?'],
  steps: ['That is a little high-level. What is the very first thing you do, and what comes right after it?', 'Can you break that into specific actions someone else could follow?'],
  exceptions: ['Think of the last time this did not go to plan. What happened, and what did you do differently?', 'Can you describe one specific case where the usual steps did not work?'],
  contacts: ['Can you name the role or team specifically, and how you reach them?', 'Who exactly would you message first, and through which channel?'],
  tools: ['Which exact tool or document would a newcomer need to open first?', 'Can you name the specific system or file you use?'],
  readiness: ['What task could a successor perform that would convince you they are ready?', 'What would you watch them do before signing off?'],
  lessons: ['Can you share a specific example of that?', 'What happened the last time someone got this wrong?'],
};

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

export function openingQuestion(topic: string, seed: string) {
  return { slot: 'overview' as SlotKey, text: pick(QUESTIONS.overview, seed)(topic) };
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
    return { slot: asked as SlotKey, text: pick(PROBES[asked as SlotKey], i.id + lastAnswer) };
  }
  const next = SLOTS.find((s) => !i.coverage[s.key] && !i.askedSlots.includes(s.key));
  if (!next) return null;
  // Echo a proper noun from mid-sentence (never sentence-initial words like "If" or "Next").
  const echo = Array.from(lastAnswer.matchAll(/(?<![.!?]\s*|^)(?<=\s)([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*)/g))
    .map((m) => m[1])
    .find((w) => w.length > 1 && !/^(I|The|This|That|We|Our|Then|If|Unless|First|Next|Finally)$/.test(w));
  const prefix = echo && next.key !== 'overview' ? `You mentioned ${echo}. ` : '';
  return { slot: next.key, text: prefix + pick(QUESTIONS[next.key], i.id + next.key)(i.topic) };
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
  const lessons = sentences(bySlot('lessons')).slice(0, 3).map((x) => `Pitfall: ${cap(x)}`);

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
    exceptions: [...exceptions, ...lessons],
    contacts,
    gaps,
    coverage,
  };
  return validated;
}
