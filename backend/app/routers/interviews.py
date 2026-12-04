"""Interviews: port of the interview functions in src/lib/services.ts."""
from __future__ import annotations

from datetime import datetime, timezone

import psycopg
from fastapi import APIRouter, Body, Depends
from fastapi.responses import JSONResponse

from .. import ai_provider, interview_engine as eng
from ..common import DAY, REVIEWERS, HttpError, User, audit, current_user, new_id, now, relative
from ..db import all_, jsonb, one, tx

router = APIRouter(prefix="/api")


def iso(dt: datetime) -> str:
    """Same format as JS Date.toISOString()."""
    dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def js_str(v) -> str:
    """String(v ?? '')."""
    if v is None:
        return ""
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v)


def load_messages(conn: psycopg.Connection, interview_id: str) -> list[dict]:
    rows = all_(conn, "SELECT role, slot, text, created_at FROM interview_messages WHERE interview_id = %s ORDER BY seq", (interview_id,))
    return [{"role": r["role"], "slot": r["slot"], "text": r["text"], "at": iso(r["created_at"])} for r in rows]


def as_record(conn: psycopg.Connection, row: dict) -> dict:
    """Interview row -> engine record (camelCase fields the engine expects)."""
    return {
        "id": row["id"],
        "row": row,
        "topic": row["topic"],
        "area": row["area"],
        "messages": load_messages(conn, row["id"]),
        "coverage": dict(row["coverage"] or {}),
        "askedSlots": list(row["asked_slots"] or []),
    }


def serialize_interview(conn: psycopg.Connection, row: dict, rec: dict | None = None) -> dict:
    rec = rec or as_record(conn, row)
    cov = rec["coverage"]
    msgs = rec["messages"]
    covered = sum(1 for v in cov.values() if v)
    tail = msgs[-1] if msgs else None
    last = tail if tail and tail["role"] == "assistant" else None
    return {
        "id": row["id"],
        "area": row["area"],
        "topic": row["topic"],
        "mode": row["mode"],
        "status": row["status"],
        "progress": eng.js_round(covered / len(eng.SLOTS) * 100),
        "coverage": [{"slot": s["key"], "label": s["label"], "covered": bool(cov.get(s["key"]))} for s in eng.SLOTS],
        "messages": msgs,
        "currentQuestion": last if row["status"] == "In Progress" else None,
        "knowledgeId": row["knowledge_id"],
        "provider": row["provider"],
        "updatedAt": relative(row["updated_at"]),
    }


def _add_message(conn: psycopg.Connection, interview_id: str, role: str, slot: str | None, text: str, at: datetime) -> None:
    conn.execute(
        """INSERT INTO interview_messages (interview_id, seq, role, slot, text, created_at)
           VALUES (%s, (SELECT COALESCE(MAX(seq), 0) + 1 FROM interview_messages WHERE interview_id = %s), %s, %s, %s, %s)""",
        (interview_id, interview_id, role, slot, text, at),
    )


@router.get("/interviews")
def list_interviews(user: User = Depends(current_user)):
    with tx() as conn:
        if user.role in REVIEWERS:
            rows = all_(conn, "SELECT * FROM interviews WHERE organization_id = %s ORDER BY updated_at DESC", (user.org_id,))
        else:
            rows = all_(
                conn,
                "SELECT * FROM interviews WHERE organization_id = %s AND user_id = %s ORDER BY updated_at DESC",
                (user.org_id, user.id),
            )
        return [serialize_interview(conn, r) for r in rows]


@router.get("/interviews/{interview_id}")
def get_interview(interview_id: str, user: User = Depends(current_user)):
    with tx() as conn:
        row = one(conn, "SELECT * FROM interviews WHERE id = %s AND organization_id = %s", (interview_id, user.org_id))
        if not row or (row["user_id"] != user.id and user.role not in REVIEWERS):
            raise HttpError(404, "Interview not found")
        return serialize_interview(conn, row)


@router.post("/interviews", status_code=201)
def create_interview(body: dict = Body(default={}), user: User = Depends(current_user)):
    area = js_str(body.get("area")).strip()
    if not area:
        raise HttpError(422, "Choose a knowledge area.")
    topic = js_str(body.get("topic")).strip() or area
    mode = "voice" if body.get("mode") == "voice" else "text"
    with tx() as conn:
        ts = now()
        iid = new_id("i")
        first = eng.opening_question(topic, iid)
        conn.execute(
            """INSERT INTO interviews (id, organization_id, user_id, area, topic, mode, status, coverage, asked_slots, provider, created_at, updated_at)
               VALUES (%s, %s, %s, %s, %s, %s, 'In Progress', %s, %s, %s, %s, %s)""",
            (iid, user.org_id, user.id, area, topic, mode, jsonb({}), jsonb([first["slot"]]), (f"{ai_provider.configured()} + rules fallback" if ai_provider.configured() else eng.INTERVIEW_PROVIDER), ts, ts),
        )
        _add_message(conn, iid, "assistant", first["slot"], first["text"], ts)
        audit(conn, user.org_id, user.id, "Interview started", f"{user.name} started capturing {topic}", "violet")
        row = one(conn, "SELECT * FROM interviews WHERE id = %s", (iid,))
        return serialize_interview(conn, row)


@router.post("/interviews/{interview_id}/answer", status_code=201)
def answer_interview(interview_id: str, body: dict = Body(default={}), user: User = Depends(current_user)):
    text = js_str(body.get("answer")).strip()
    if not text:
        raise HttpError(422, "Answer cannot be empty.")
    if len(text) > 5000:
        raise HttpError(422, "Answer is too long (5000 characters max).")
    with tx() as conn:
        row = one(
            conn,
            "SELECT * FROM interviews WHERE id = %s AND organization_id = %s AND user_id = %s FOR UPDATE",
            (interview_id, user.org_id, user.id),
        )
        if not row:
            raise HttpError(404, "Interview not found")
        if row["status"] != "In Progress":
            raise HttpError(409, "Interview is already completed.")
        rec = as_record(conn, row)
        msgs = rec["messages"]
        if not msgs or msgs[-1]["role"] != "assistant":
            raise HttpError(409, "All topics are covered. Finish the interview to generate the document.")
        ts = now()
        asked = next((m["slot"] for m in reversed(msgs) if m["role"] == "assistant"), None) or "overview"
        _add_message(conn, interview_id, "user", asked, text, ts)
        msgs.append({"role": "user", "slot": asked, "text": text, "at": iso(ts)})
        for slot in eng.score_answer(asked, text):
            rec["coverage"][slot] = True
        # LLM first (validated); deterministic engine whenever the provider is absent, slow or invalid.
        ai = ai_provider.next_turn(rec, asked, text) if ai_provider.configured() else None
        if ai:
            for slot in ai["covered"]:
                rec["coverage"][slot] = True
            turns = sum(1 for m in msgs if m["role"] == "assistant")
            all_covered = all(rec["coverage"].get(k) for k in ai_provider.SLOT_KEYS)
            nxt = None if (ai["stop"] or all_covered or turns >= eng.MAX_QUESTIONS) else {"slot": ai["slot"], "text": ai["question"]}
            conn.execute("UPDATE interviews SET provider = %s WHERE id = %s", (f"{ai['provider']} + rules fallback", interview_id))
        else:
            nxt = eng.next_question(rec, asked, text)
        if nxt:
            _add_message(conn, interview_id, "assistant", nxt["slot"], nxt["text"], ts)
            rec["askedSlots"].append(nxt["slot"])
        conn.execute(
            "UPDATE interviews SET coverage = %s, asked_slots = %s, updated_at = %s WHERE id = %s AND organization_id = %s",
            (jsonb(rec["coverage"]), jsonb(rec["askedSlots"]), ts, interview_id, user.org_id),
        )
        row = one(conn, "SELECT * FROM interviews WHERE id = %s", (interview_id,))
        return serialize_interview(conn, row)


@router.post("/interviews/{interview_id}/complete", status_code=201)
def complete_interview(interview_id: str, user: User = Depends(current_user)):
    from .knowledge import serialize_knowledge

    with tx() as conn:
        row = one(
            conn,
            "SELECT * FROM interviews WHERE id = %s AND organization_id = %s AND user_id = %s FOR UPDATE",
            (interview_id, user.org_id, user.id),
        )
        if not row:
            raise HttpError(404, "Interview not found")
        if row["status"] == "Completed":
            k = None
            if row["knowledge_id"]:
                k = one(conn, "SELECT * FROM knowledge_items WHERE id = %s AND organization_id = %s", (row["knowledge_id"], user.org_id))
            return {"interview": serialize_interview(conn, row), "knowledge": serialize_knowledge(conn, k) if k else None}
        rec = as_record(conn, row)
        if not any(m["role"] == "user" for m in rec["messages"]):
            raise HttpError(422, "Answer at least one question first.")
        ex = eng.extract_knowledge(rec)
        ai_ex = ai_provider.extract(rec) if ai_provider.configured() else None
        if ai_ex:
            # Coverage and gaps stay deterministic (auditable); content comes from the validated LLM extraction.
            ex.update(
                title=ai_ex["title"], type=ai_ex["type"], description=ai_ex["description"],
                steps=ai_ex["steps"] + [f"Tooling: {t}" for t in ai_ex["tools"]],
                exceptions=ai_ex["exceptions"], contacts=ai_ex["contacts"],
            )
        ts = now()
        kid = new_id("k")
        conn.execute(
            """INSERT INTO knowledge_items (id, organization_id, title, type, area, owner_id, status, confidentiality, coverage,
                 description, steps, exceptions, contacts, gaps, source, source_interview_id, review_date, verified_at, verified_by,
                 created_at, updated_at)
               VALUES (%s, %s, %s, %s, %s, %s, 'Review', 'Internal', %s, %s, %s, %s, %s, %s, %s, %s, %s, NULL, NULL, %s, %s)""",
            (
                kid, user.org_id, ex["title"], ex["type"], row["area"], user.id, ex["coverage"], ex["description"],
                jsonb(ex["steps"]), jsonb(ex["exceptions"]), jsonb(ex["contacts"]), jsonb(ex["gaps"]),
                f"Interview with {user.name}", row["id"], ts + 7 * DAY, ts, ts,
            ),
        )
        conn.execute(
            """INSERT INTO knowledge_versions (knowledge_item_id, version, description, steps, exceptions, contacts, edited_by, created_at)
               VALUES (%s, 1, %s, %s, %s, %s, %s, %s)""",
            (kid, ex["description"], jsonb(ex["steps"]), jsonb(ex["exceptions"]), jsonb(ex["contacts"]), user.id, ts),
        )
        conn.execute(
            "UPDATE interviews SET status = 'Completed', knowledge_id = %s, updated_at = %s WHERE id = %s AND organization_id = %s",
            (kid, ts, row["id"], user.org_id),
        )
        audit(conn, user.org_id, user.id, "New interview completed", f'{user.name} captured "{ex["title"]}" — awaiting review', "violet")
        row = one(conn, "SELECT * FROM interviews WHERE id = %s", (row["id"],))
        k = one(conn, "SELECT * FROM knowledge_items WHERE id = %s", (kid,))
        return {"interview": serialize_interview(conn, row, None), "knowledge": serialize_knowledge(conn, k)}
