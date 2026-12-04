"""Documents: upload/extract, list, detail, evidence links, delete (port of services.ts documents section)."""
from __future__ import annotations

import math
import re
from typing import Any

import psycopg
from fastapi import APIRouter, Body, Depends

from ..common import HttpError, User, audit, can_see_restricted, current_user, name_of, new_id, relative, require_role
from ..db import all_, one, tx
from ..ingest import extract_text

router = APIRouter(prefix="/api")

ALLOWED_TYPES = ["PDF", "DOCX", "TXT", "MD"]


def serialize_document(conn: psycopg.Connection, d: dict) -> dict[str, Any]:
    linked = all_(
        conn,
        """SELECT k.id, k.title, k.status FROM document_links l JOIN knowledge_items k ON k.id = l.knowledge_item_id
           WHERE l.document_id = %s AND k.organization_id = %s ORDER BY l.created_at""",
        (d["id"], d["organization_id"]),
    )
    size = int(d["size_bytes"] or 0)
    text = d["text"] or ""
    stripped = text.strip()
    return {
        "id": d["id"], "name": d["name"], "type": d["type"], "status": d["status"], "area": d["area"],
        "size": f"{size / 1_048_576:.1f} MB" if size > 1_000_000 else f"{max(1, math.floor(size / 1024 + 0.5))} KB",
        "updatedAt": relative(d["updated_at"]), "linkedItems": len(linked), "preview": text[:240],
        "uploadedBy": name_of(conn, d["uploaded_by"]), "uploadedById": d["uploaded_by"],
        "words": len(re.split(r"\s+", stripped)) if stripped else 0,
        "linked": [{"id": k["id"], "title": k["title"], "status": k["status"]} for k in linked],
    }


def _find(conn: psycopg.Connection, user: User, doc_id: str, lock: bool = False) -> dict:
    sql = "SELECT * FROM documents WHERE id = %s AND organization_id = %s" + (" FOR UPDATE" if lock else "")
    d = one(conn, sql, (doc_id, user.org_id))
    if not d:
        raise HttpError(404, "Document not found")
    return d


@router.get("/documents")
def list_documents(user: User = Depends(current_user)):
    with tx() as conn:
        rows = all_(conn, "SELECT * FROM documents WHERE organization_id = %s ORDER BY updated_at DESC", (user.org_id,))
        return [serialize_document(conn, d) for d in rows]


@router.post("/documents", status_code=201)
def add_document(body: dict = Body(default={}), user: User = Depends(current_user)):
    raw_name = body.get("name")
    name = str(raw_name if raw_name is not None else "").strip()
    typ = name.split(".")[-1].upper()
    if not name or typ not in ALLOWED_TYPES:
        raise HttpError(422, f"Supported files: {', '.join(ALLOWED_TYPES)}.")
    try:
        size = float(body.get("sizeBytes") or 0)
    except (TypeError, ValueError):
        size = 0.0
    if math.isnan(size):
        size = 0.0
    if size > 20 * 1_048_576:
        raise HttpError(413, "Files must be under 20 MB.")
    if body.get("base64"):
        text = extract_text(name, str(body["base64"]))
    else:
        text = str(body.get("text") if body.get("text") is not None else "")
    status = "Indexed" if text.strip() else "Failed"
    area = str(body.get("area") if body.get("area") is not None else "General")
    with tx() as conn:
        doc_id = new_id("d")
        conn.execute(
            """INSERT INTO documents (id, organization_id, name, type, status, size_bytes, area, text, uploaded_by, updated_at)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,now())""",
            (doc_id, user.org_id, name, typ, status, int(size) or len(text), area, text[:200_000], user.id),
        )
        kid = body.get("knowledgeId")
        if kid:
            k = one(conn, "SELECT * FROM knowledge_items WHERE id = %s AND organization_id = %s", (str(kid), user.org_id))
            if k and can_see_restricted(user, k):
                conn.execute("INSERT INTO document_links (document_id, knowledge_item_id) VALUES (%s,%s)", (doc_id, k["id"]))
        indexed = status == "Indexed"
        audit(conn, user.org_id, user.id, "Document uploaded",
              f"{name} {'was indexed' if indexed else 'could not be parsed'}", "info" if indexed else "critical")
        return serialize_document(conn, _find(conn, user, doc_id))


@router.get("/documents/{doc_id}")
def get_document(doc_id: str, user: User = Depends(current_user)):
    with tx() as conn:
        d = _find(conn, user, doc_id)
        text = d["text"] or ""
        return {**serialize_document(conn, d), "text": text[:50_000], "truncated": len(text) > 50_000}


@router.patch("/documents/{doc_id}")
def update_document_links(doc_id: str, body: dict = Body(default={}), user: User = Depends(current_user)):
    with tx() as conn:
        d = _find(conn, user, doc_id, lock=True)
        link, unlink = body.get("link"), body.get("unlink")
        if link:
            k = one(conn, "SELECT * FROM knowledge_items WHERE id = %s AND organization_id = %s", (str(link), user.org_id))
            if not k or not can_see_restricted(user, k):
                raise HttpError(404, "Knowledge item not found")
            cur = conn.execute(
                "INSERT INTO document_links (document_id, knowledge_item_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                (d["id"], k["id"]),
            )
            if cur.rowcount:
                audit(conn, user.org_id, user.id, "Evidence linked", f'{d["name"]} now supports "{k["title"]}"', "info")
        if unlink:
            cur = conn.execute(
                "DELETE FROM document_links WHERE document_id = %s AND knowledge_item_id = %s", (d["id"], str(unlink))
            )
            if cur.rowcount:
                audit(conn, user.org_id, user.id, "Evidence unlinked", f'{d["name"]} was unlinked from an item', "info")
        if body.get("area") is not None:
            conn.execute("UPDATE documents SET area = %s WHERE id = %s", (str(body["area"]).strip()[:80] or "General", d["id"]))
        conn.execute("UPDATE documents SET updated_at = now() WHERE id = %s", (d["id"],))
        return serialize_document(conn, _find(conn, user, doc_id))


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: str, user: User = Depends(current_user)):
    with tx() as conn:
        d = _find(conn, user, doc_id, lock=True)
        if d["uploaded_by"] != user.id:
            require_role(user, ["Admin", "Manager"], "delete documents uploaded by someone else")
        conn.execute("DELETE FROM documents WHERE id = %s AND organization_id = %s", (d["id"], user.org_id))
        audit(conn, user.org_id, user.id, "Document deleted", f"{d['name']} was deleted by {user.name}", "critical")
        return {"ok": True}
