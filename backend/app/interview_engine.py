"""Adaptive text interview engine (deterministic, provider-free). Exact port of src/lib/interview-engine.ts.

The interview tracks coverage of knowledge "slots". After each answer it detects which slots the answer
covered, probes vague answers once, then moves to the most important uncovered slot.

An interview passed to these functions is a dict with: id, topic, messages [{role, slot, text}],
coverage {slot: bool}, askedSlots [slot].
"""
from __future__ import annotations

import re
from typing import Any, Callable

INTERVIEW_PROVIDER = "bb-rules-engine v1.0"
MAX_QUESTIONS = 10

_F = re.IGNORECASE | re.ASCII  # JS regexes without the u flag: ASCII \b and \w

SLOTS: list[dict[str, Any]] = [
    {"key": "overview", "label": "Purpose & trigger", "detect": r"\b(when|whenever|starts?|trigger|signal|notice|alert|purpose|goal|because)\b"},
    {"key": "steps", "label": "Step-by-step process", "detect": r"\b(first|then|next|after|finally|step|run|check|open|click|export|import|confirm)\b"},
    {"key": "exceptions", "label": "Exceptions & edge cases", "detect": r"\b(if|unless|except|exception|edge case|workaround|fails?|failure|instead|otherwise)\b"},
    {"key": "contacts", "label": "People & escalation", "detect": r"\b(call|ping|escalat\w*|team|lead|manager|owner|on-?call|contact|slack|email)\b"},
    {"key": "tools", "label": "Systems & tools", "detect": r"\b(dashboard|tool|system|portal|script|job|database|vault|console|scheduler|api|queue|runbook|sheet)\b"},
    {"key": "readiness", "label": "Successor readiness", "detect": r"\b(ready|readiness|successor|prove|evidence|demonstrate|drill|without me|on their own)\b"},
    {"key": "lessons", "label": "Lessons & pitfalls", "detect": r"\b(mistake|lesson|learned|learnt|pitfall|avoid|advice|wish|hard way|never|always)\b"},
]
for _s in SLOTS:
    _s["re"] = re.compile(_s["detect"], _F)

QUESTIONS: dict[str, list[Callable[[str], str]]] = {
    "overview": [
        lambda t: f"Let's start with {t}. What is it for, and what is the first signal that tells you it needs your attention?",
        lambda t: f"In your own words, what does {t} do for the business, and what usually kicks off your work on it?",
        lambda t: f"Imagine explaining {t} to someone on their first day. Why does it matter, and how do you know when something is wrong?",
    ],
    "steps": [
        lambda t: f"Walk me through how you actually handle {t}, step by step, as if a new teammate were watching over your shoulder.",
        lambda t: "Think about the last time you did this. What did you do first, what came next, and how did you know you were done?",
        lambda t: f"If you had to write a checklist for {t}, what would the steps be, in order?",
    ],
    "exceptions": [
        lambda t: "Which exception or edge case is missing from the written docs, and how do you handle it in practice?",
        lambda t: "What goes wrong most often, and what is your workaround when it does?",
        lambda t: "Is there a situation where the normal process does not apply? What do you do instead?",
    ],
    "contacts": [
        lambda t: "Who do you call or escalate to when this goes sideways, and what do they need from you in the first five minutes?",
        lambda t: "Which people or teams does this depend on, and how do you reach them when it is urgent?",
        lambda t: "If you were unavailable tomorrow, who would someone need to talk to, and about what?",
    ],
    "tools": [
        lambda t: "Which systems, dashboards, scripts or documents do you rely on for this, and is there anything only you have access to?",
        lambda t: "What tools do you open when you work on this? Are any passwords, scripts or bookmarks only on your machine?",
        lambda t: "Where does the information live: which dashboards, repositories, spreadsheets or runbooks?",
    ],
    "readiness": [
        lambda t: "How would you know a successor is ready to own this without you in the room? Describe the evidence, not a feeling.",
        lambda t: "What task should a successor perform on their own before you would trust them with this?",
        lambda t: "What would a successor need to demonstrate for you to hand this over with confidence?",
    ],
    "lessons": [
        lambda t: "What is the most common mistake a newcomer makes here, and how can they avoid it?",
        lambda t: "What did you learn the hard way about this that you wish someone had told you?",
        lambda t: "If you could leave one piece of advice for whoever takes this over, what would it be?",
    ],
}

PROBES: dict[str, list[str]] = {
    "overview": ["Can you be more concrete? What exactly do you see or receive that starts this work?", "Could you give a real example of when this needed your attention?"],
    "steps": ["That is a little high-level. What is the very first thing you do, and what comes right after it?", "Can you break that into specific actions someone else could follow?"],
    "exceptions": ["Think of the last time this did not go to plan. What happened, and what did you do differently?", "Can you describe one specific case where the usual steps did not work?"],
    "contacts": ["Can you name the role or team specifically, and how you reach them?", "Who exactly would you message first, and through which channel?"],
    "tools": ["Which exact tool or document would a newcomer need to open first?", "Can you name the specific system or file you use?"],
    "readiness": ["What task could a successor perform that would convince you they are ready?", "What would you watch them do before signing off?"],
    "lessons": ["Can you share a specific example of that?", "What happened the last time someone got this wrong?"],
}


def word_count(s: str) -> int:
    return len(s.split())


def pick(lst: list, seed: str):
    """Same hash as the TS pick(): iterates code points, uses the first UTF-16 code unit of each."""
    h = 0
    for ch in seed:
        c = ord(ch)
        if c > 0xFFFF:
            c = 0xD800 + ((c - 0x10000) >> 10)
        h = (h * 31 + c) & 0xFFFFFFFF
    return lst[h % len(lst)]


def opening_question(topic: str, seed: str) -> dict:
    return {"slot": "overview", "text": pick(QUESTIONS["overview"], seed)(topic)}


def score_answer(asked: str, text: str) -> list[str]:
    """Slots the answer satisfied: the asked slot (if substantive) plus any others it clearly mentions."""
    covered: list[str] = []
    wc = word_count(text)
    if wc >= 12:
        covered.append(asked)
    for s in SLOTS:
        hits = len(s["re"].findall(text))
        if hits >= 2 and wc >= 15 and s["key"] not in covered:
            covered.append(s["key"])
    return covered


_PROPER = re.compile(r"[A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*")
_SENT_END = re.compile(r"[.!?]\s*$")
_SKIP = re.compile(r"^(I|The|This|That|We|Our|Then|If|Unless|First|Next|Finally)$")


def _echo_candidates(text: str) -> list[str]:
    """Equivalent of /(?<![.!?]\\s*|^)(?<=\\s)([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*)/g:
    a capitalised word/phrase preceded by whitespace and not at a sentence start."""
    out: list[str] = []
    p = 1
    while p < len(text):
        if text[p - 1].isspace() and not _SENT_END.search(text[:p]):
            m = _PROPER.match(text, p)
            if m:
                out.append(m.group(0))
                p = m.end()
                continue
        p += 1
    return out


def next_question(i: dict, asked: str, last_answer: str) -> dict | None:
    assistant_turns = sum(1 for m in i["messages"] if m["role"] == "assistant")
    if assistant_turns >= MAX_QUESTIONS:
        return None
    coverage = i["coverage"]
    asked_slots = i["askedSlots"]
    probed_already = sum(1 for s in asked_slots if s == asked) > 1
    if not coverage.get(asked) and not probed_already and word_count(last_answer) < 12:
        return {"slot": asked, "text": pick(PROBES[asked], i["id"] + last_answer)}
    nxt = next((s for s in SLOTS if not coverage.get(s["key"]) and s["key"] not in asked_slots), None)
    if not nxt:
        return None
    echo = next((w for w in _echo_candidates(last_answer) if len(w) > 1 and not _SKIP.match(w)), None)
    prefix = f"You mentioned {echo}. " if echo and nxt["key"] != "overview" else ""
    return {"slot": nxt["key"], "text": prefix + pick(QUESTIONS[nxt["key"]], i["id"] + nxt["key"])(i["topic"])}


_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+|;\s+")
_LEAD = re.compile(r"^[-*\d.)\s]+")


def sentences(s: str) -> list[str]:
    parts = (_LEAD.sub("", x.strip()) for x in _SPLIT.split(s))
    return [x for x in parts if word_count(x) >= 3]


def cap(s: str) -> str:
    return s[0].upper() + s[1:] if s else s


_COND = re.compile(r"\b(if|unless|except|otherwise)\b", _F)
_DECISION = re.compile(r"\b(decid|chose|trade-?off)\w*", _F)
_TROUBLE = re.compile(r"\b(error|timeout|fail|outage|broken|debug)\w*", _F)


def extract_knowledge(i: dict) -> dict:
    msgs = i["messages"]

    def by_slot(slot: str) -> str:
        return " ".join(m["text"] for m in msgs if m["role"] == "user" and m.get("slot") == slot)

    all_text = " ".join(m["text"] for m in msgs if m["role"] == "user")

    overview = sentences(by_slot("overview"))
    steps = [cap(x) for x in sentences(by_slot("steps"))[:8]]
    exc = list(dict.fromkeys(
        sentences(by_slot("exceptions"))
        + [s for s in sentences(all_text) if _COND.search(s) and cap(s) not in steps]
    ))
    exceptions = [cap(x) for x in exc[:6]]
    contacts = [cap(x) for x in sentences(by_slot("contacts"))[:4]]
    tools = [cap(x) for x in sentences(by_slot("tools"))[:3]]
    lessons = [f"Pitfall: {cap(x)}" for x in sentences(by_slot("lessons"))[:3]]

    cov = i["coverage"]
    gaps = [f"{s['label']} not yet captured" for s in SLOTS if not cov.get(s["key"])]
    coverage = js_round(sum(1 for s in SLOTS if cov.get(s["key"])) / len(SLOTS) * 100)
    description = (" ".join(overview[:2]) or " ".join(sentences(all_text)[:2]) or all_text)[:600]

    if _DECISION.search(all_text):
        typ = "Decision"
    elif len(exceptions) >= len(steps) and len(exceptions) > 1:
        typ = "Exception"
    elif _TROUBLE.search(all_text):
        typ = "Troubleshooting"
    else:
        typ = "Workflow"

    return {
        "title": cap(i["topic"])[:120],
        "type": typ,
        "description": description if len(description) >= 20 else f"{cap(i['topic'])}: {all_text}"[:600],
        "steps": steps + [f"Tooling: {t}" for t in tools] if steps else tools,
        "exceptions": exceptions + lessons,
        "contacts": contacts,
        "gaps": gaps,
        "coverage": coverage,
    }


def js_round(x: float) -> int:
    """Math.round (half up), not Python's banker's rounding."""
    import math

    return int(math.floor(x + 0.5))
