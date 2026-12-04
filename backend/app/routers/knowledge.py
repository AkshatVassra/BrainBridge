"""Knowledge items: list, detail, review lifecycle (port of services.ts knowledge section)."""
from __future__ import annotations

from typing import Any

import psycopg
from fastapi import APIRouter, Body, Depends

from ..common import (
    DAY, REVIEWERS, HttpError, User, audit, can_see_restricted, current_user, fmt_date, name_of, now,
    org_settings, relative, require_role, visibility_sql,
)
from ..db import all_, jsonb, one, tx
from ..embeddings import reindex_item

router = APIRouter(prefix="/api")


def serialize_knowledge(conn: psycopg.Connection, k: dict) -> dict[str, Any]:
    """Serialize a knowledge_items row (same shape as serializeKnowledge in services.ts)."""
    docs = all_(
        conn,
        """SELECT d.id, d.name, d.type, d.status FROM document_links l JOIN documents d ON d.id = l.document_id
           WHERE l.knowledge_item_id = %s AND d.organization_id = %s ORDER BY l.created_at""",
        (k["id"], k["organization_id"]),
    )
    versions = all_(
        conn,
        "SELECT version, edited_by, created_at FROM knowledge_versions WHERE knowledge_item_id = %s ORDER BY version",
        (k["id"],),
    )
    return {
        "id": k["id"],
        "title": k["title"],
        "type": k["type"],
        "area": k["area"],
        "owner": name_of(conn, k["owner_id"]),
        "ownerId": k["owner_id"],
        "status": k["status"],
        "confidentiality": k["confidentiality"],
        "updatedAt": relative(k["updated_at"]),
        "reviewDate": fmt_date(k["review_date"]),
        "coverage": k["coverage"],
        "description": k["description"],
        "steps": k["steps"],
        "exceptions": k["exceptions"],
        "contacts": k["contacts"],
        "gaps": k["gaps"],
        "source": k["source"],
        "sourceInterviewId": k["source_interview_id"],
        "verifiedAt": fmt_date(k["verified_at"]),
        "verifiedBy": name_of(conn, k["verified_by"]) if k["verified_by"] else None,
        "reviewNote": k["review_note"] or None,
        "documents": [{"id": d["id"], "name": d["name"], "type": d["type"], "status": d["status"]} for d in docs],
        "versions": [{"version": v["version"], "editedBy": name_of(conn, v["edited_by"]), "at": fmt_date(v["created_at"])} for v in versions],
    }


def _load(conn: psycopg.Connection, user: User, item_id: str, lock: bool = False) -> dict:
    sql = "SELECT * FROM knowledge_items WHERE id = %s AND organization_id = %s" + (" FOR UPDATE" if lock else "")
    k = one(conn, sql, (item_id, user.org_id))
    if not k or not can_see_restricted(user, k):
        raise HttpError(404, "Knowledge item not found")
    return k


@router.get("/knowledge")
def list_knowledge(query: str | None = None, status: str | None = None, user: User = Depends(current_user)):
    where, params = visibility_sql(user, "k")
    sql = f"SELECT k.* FROM knowledge_items k LEFT JOIN users u ON u.id = k.owner_id WHERE {where}"
    args: list[Any] = list(params)
    if status and status != "All":
        sql += " AND k.status = %s"
        args.append(status)
    else:
        sql += " AND k.status NOT IN ('Rejected', 'Archived')"
    if query:
        sql += (
            " AND strpos(lower(k.title || ' ' || k.area || ' ' || COALESCE(u.name, 'Unassigned') || ' ' || k.description),"
            " lower(%s)) > 0"
        )
        args.append(query)
    sql += " ORDER BY k.updated_at DESC"
    with tx() as conn:
        return [serialize_knowledge(conn, k) for k in all_(conn, sql, args)]


@router.get("/knowledge/{item_id}")
def get_knowledge(item_id: str, user: User = Depends(current_user)):
    with tx() as conn:
        return serialize_knowledge(conn, _load(conn, user, item_id))


def _set_status(conn: psycopg.Connection, item_id: str, status: str) -> None:
    conn.execute("UPDATE knowledge_items SET status = %s, updated_at = now() WHERE id = %s", (status, item_id))
    reindex_item(conn, item_id)


def _fresh(conn: psycopg.Connection, item_id: str) -> dict:
    return serialize_knowledge(conn, one(conn, "SELECT * FROM knowledge_items WHERE id = %s", (item_id,)))


@router.patch("/knowledge/{item_id}")
def review_knowledge(item_id: str, body: dict = Body(default={}), user: User = Depends(current_user)):
    decision = body.get("decision")
    note = body.get("note")
    with tx() as conn:
        k = _load(conn, user, item_id, lock=True)
        kid = k["id"]
        title = k["title"]

        if decision == "edit":
            if k["owner_id"] != user.id:
                require_role(user, REVIEWERS, "edit knowledge owned by someone else")
            description = k["description"]
            steps, exceptions = k["steps"], k["exceptions"]
            if body.get("title") is not None:
                title = str(body["title"]).strip() or title
            if body.get("description") is not None:
                d = str(body["description"]).strip()
                if len(d) < 20:
                    raise HttpError(422, "Description must be at least 20 characters.")
                description = d
            if isinstance(body.get("steps"), list):
                steps = [s for s in (str(x) if x is not None else "null" for x in body["steps"]) if s]
            if isinstance(body.get("exceptions"), list):
                exceptions = [s for s in (str(x) if x is not None else "null" for x in body["exceptions"]) if s]
            status = "Review" if k["status"] == "Verified" else k["status"]
            conn.execute(
                "UPDATE knowledge_items SET title=%s, description=%s, steps=%s, exceptions=%s, status=%s, updated_at=now() WHERE id=%s",
                (title, description, jsonb(steps), jsonb(exceptions), status, kid),
            )
            ver = one(conn, "SELECT COALESCE(MAX(version), 0) + 1 AS v FROM knowledge_versions WHERE knowledge_item_id = %s", (kid,))["v"]
            conn.execute(
                """INSERT INTO knowledge_versions (knowledge_item_id, version, description, steps, exceptions, contacts, edited_by)
                   VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                (kid, ver, description, jsonb(steps), jsonb(exceptions), jsonb(k["contacts"]), user.id),
            )
            reindex_item(conn, kid)
            audit(conn, user.org_id, user.id, "Knowledge edited", f'{user.name} edited "{title}" (v{ver})', "info")
            return _fresh(conn, kid)

        if decision == "submit":
            if k["owner_id"] != user.id:
                require_role(user, REVIEWERS, "submit this item")
            if k["status"] not in ("Draft", "Outdated"):
                raise HttpError(409, f"Cannot submit an item in {k['status']}.")
            _set_status(conn, kid, "Review")
            audit(conn, user.org_id, user.id, "Submitted for review", f'"{title}" entered the review queue', "info")
            return _fresh(conn, kid)

        require_role(user, REVIEWERS, "review knowledge")
        if decision == "archive":
            if k["status"] == "Archived":
                raise HttpError(409, "Item is already archived.")
            _set_status(conn, kid, "Archived")
            audit(conn, user.org_id, user.id, "Knowledge archived", f'"{title}" was archived by {user.name}', "info")
            return _fresh(conn, kid)
        if decision == "restore":
            if k["status"] not in ("Archived", "Rejected"):
                raise HttpError(409, "Only archived or rejected items can be restored.")
            _set_status(conn, kid, "Draft")
            audit(conn, user.org_id, user.id, "Knowledge restored", f'"{title}" was restored to Draft', "info")
            return _fresh(conn, kid)
        if decision == "mark_outdated":
            if k["status"] != "Verified":
                raise HttpError(409, "Only verified items can be marked outdated.")
            _set_status(conn, kid, "Outdated")
            audit(conn, user.org_id, user.id, "Marked outdated", f'"{title}" needs re-verification', "critical")
            return _fresh(conn, kid)
        if k["status"] not in ("Review", "Draft", "Outdated"):
            raise HttpError(409, f"Item is {k['status']}; only Draft, Review or Outdated items can be reviewed.")
        if k["owner_id"] == user.id:
            raise HttpError(403, "You cannot verify knowledge you own. Another reviewer must approve it.")

        settings = org_settings(conn, user.org_id)
        note_str = str(note) if note else ""
        if decision == "approve":
            if not k["steps"] and len(k["description"]) < 40:
                raise HttpError(422, "Item lacks enough content to verify.")
            ts = now()
            conn.execute(
                "UPDATE knowledge_items SET status='Verified', verified_at=%s, verified_by=%s, review_date=%s WHERE id=%s",
                (ts, user.id, ts + int(settings["reviewIntervalDays"]) * DAY, kid),
            )
            audit(conn, user.org_id, user.id, "Knowledge approved", f'"{title}" was verified by {user.name}', "success")
        elif decision in ("reject", "request_changes") and settings.get("requireReviewNote") and not note_str.strip():
            raise HttpError(422, "Your workspace requires a note when rejecting or requesting changes.")
        elif decision == "reject":
            conn.execute("UPDATE knowledge_items SET status='Rejected' WHERE id=%s", (kid,))
            audit(conn, user.org_id, user.id, "Knowledge rejected", f'"{title}" was rejected{": " + note_str if note_str else ""}', "critical")
        elif decision == "request_changes":
            conn.execute("UPDATE knowledge_items SET status='Draft' WHERE id=%s", (kid,))
            audit(conn, user.org_id, user.id, "Changes requested", f'{user.name} asked for changes on "{title}"', "violet")
        else:
            raise HttpError(400, "Unknown decision")
        conn.execute("UPDATE knowledge_items SET review_note=%s, updated_at=now() WHERE id=%s", (note_str or None, kid))
        reindex_item(conn, kid)
        return _fresh(conn, kid)
