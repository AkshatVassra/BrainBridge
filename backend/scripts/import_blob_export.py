"""One-off migration: import workspaces exported from the old Vercel Blob JSON store into PostgreSQL.

Usage:  DATABASE_URL=... python scripts/import_blob_export.py export.json
Idempotent: existing rows (same id / email) are skipped.
"""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import psycopg  # noqa: E402
from psycopg.rows import dict_row  # noqa: E402
from psycopg.types.json import Jsonb  # noqa: E402

from app.embeddings import reindex_org  # noqa: E402


def main(path: str) -> None:
    data = json.load(open(path, encoding="utf8"))
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
        for o in data["orgs"]:
            conn.execute(
                "INSERT INTO organizations (id, name, plan, settings) VALUES (%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING",
                (o["id"], o["name"], o.get("plan", "Trial"), Jsonb(o.get("settings") or {})),
            )
        for u in data["users"]:
            exists = conn.execute("SELECT 1 FROM users WHERE id=%s OR lower(email)=lower(%s)", (u["id"], u["email"])).fetchone()
            if not exists:
                conn.execute(
                    "INSERT INTO users (id, organization_id, name, email, role, team, password_hash) VALUES (%s,%s,%s,%s,%s,%s,%s)",
                    (u["id"], u["orgId"], u["name"], u["email"], u["role"], u.get("team") or "General", u.get("passwordHash")),
                )
        user_ids = {r["id"] for r in conn.execute("SELECT id FROM users").fetchall()}
        uid = lambda x: x if x in user_ids else None  # noqa: E731

        for k in data["knowledge"]:
            conn.execute(
                """INSERT INTO knowledge_items (id, organization_id, title, type, area, owner_id, status, confidentiality, coverage,
                   description, steps, exceptions, contacts, gaps, source, source_interview_id, review_date, verified_at, verified_by,
                   review_note, created_at, updated_at)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING""",
                (k["id"], k["orgId"], k["title"], k["type"], k["area"], uid(k.get("ownerId")), k["status"], k.get("confidentiality", "Internal"),
                 int(k.get("coverage") or 0), k["description"], Jsonb(k.get("steps") or []), Jsonb(k.get("exceptions") or []),
                 Jsonb(k.get("contacts") or []), Jsonb(k.get("gaps") or []), k.get("source") or "Manual entry", k.get("sourceInterviewId"),
                 k.get("reviewDate"), k.get("verifiedAt"), uid(k.get("verifiedBy")), k.get("reviewNote"), k["createdAt"], k["updatedAt"]),
            )
            for v in k.get("versions") or []:
                conn.execute(
                    """INSERT INTO knowledge_versions (knowledge_item_id, version, description, steps, exceptions, contacts, edited_by, created_at)
                       VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
                    (k["id"], v["version"], v["description"], Jsonb(v.get("steps") or []), Jsonb(v.get("exceptions") or []),
                     Jsonb(v.get("contacts") or []), uid(v.get("editedBy")), v["at"]),
                )
        for i in data["interviews"]:
            if not uid(i["userId"]):
                continue
            conn.execute(
                """INSERT INTO interviews (id, organization_id, user_id, area, topic, mode, status, coverage, asked_slots, knowledge_id,
                   provider, created_at, updated_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING""",
                (i["id"], i["orgId"], i["userId"], i["area"], i["topic"], i.get("mode", "text"), i["status"], Jsonb(i.get("coverage") or {}),
                 Jsonb(i.get("askedSlots") or []), i.get("knowledgeId"), i.get("provider", "bb-rules-engine v1.0"), i["createdAt"], i["updatedAt"]),
            )
            for n, m in enumerate(i.get("messages") or []):
                conn.execute(
                    "INSERT INTO interview_messages (interview_id, seq, role, slot, text, created_at) VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                    (i["id"], n, m["role"], m.get("slot"), m["text"], m["at"]),
                )
        for d in data["documents"]:
            conn.execute(
                """INSERT INTO documents (id, organization_id, name, type, status, size_bytes, area, text, uploaded_by, updated_at)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING""",
                (d["id"], d["orgId"], d["name"], d["type"], d["status"], int(d.get("sizeBytes") or 0), d.get("area") or "General",
                 d.get("text") or "", uid(d.get("uploadedBy")), d["updatedAt"]),
            )
            for kid in d.get("linkedKnowledgeIds") or []:
                conn.execute(
                    "INSERT INTO document_links (document_id, knowledge_item_id) SELECT %s, %s WHERE EXISTS (SELECT 1 FROM knowledge_items WHERE id=%s) ON CONFLICT DO NOTHING",
                    (d["id"], kid, kid),
                )
        for t in data["transfers"]:
            conn.execute(
                """INSERT INTO transfer_plans (id, organization_id, title, area, owner_id, successor_id, status, due, readiness_note, verified_by, created_at)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING""",
                (t["id"], t["orgId"], t["title"], t["area"], uid(t.get("ownerId")), uid(t.get("successorId")), t["status"], t.get("due"),
                 t.get("readinessNote"), uid(t.get("verifiedBy")), t["createdAt"]),
            )
            for n, task in enumerate(t.get("tasks") or []):
                conn.execute(
                    "INSERT INTO transfer_tasks (id, transfer_plan_id, position, title, status, evidence) VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING",
                    (task["id"], t["id"], n, task["title"], task["status"], task.get("evidence")),
                )
        for a in data["audit"]:
            conn.execute(
                "INSERT INTO audit_events (id, organization_id, actor_id, action, detail, tone, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (id) DO NOTHING",
                (a["id"], a["orgId"], a.get("actorId"), a["action"], a["detail"], a.get("tone", "info"), a["at"]),
            )
        for o in data["orgs"]:
            reindex_org(conn, o["id"])
        conn.commit()
        for o in data["orgs"]:
            c = conn.execute(
                "SELECT (SELECT count(*) FROM users WHERE organization_id=%s) u, (SELECT count(*) FROM knowledge_items WHERE organization_id=%s) k, "
                "(SELECT count(*) FROM interviews WHERE organization_id=%s) i, (SELECT count(*) FROM documents WHERE organization_id=%s) d",
                (o["id"],) * 4,
            ).fetchone()
            print(o["name"], o["id"], dict(c))


if __name__ == "__main__":
    main(sys.argv[1])
