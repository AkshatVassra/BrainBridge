"""Dashboard summary, onboarding checklist and activity feed."""
from __future__ import annotations

from datetime import timedelta

import psycopg
from fastapi import APIRouter, Depends

from ..common import User, current_user, now, relative
from ..db import all_, one, tx
from .risk import compute_risks, js_round

router = APIRouter(prefix="/api")


def _exists(conn, sql: str, params) -> bool:
    return one(conn, f"SELECT EXISTS ({sql}) AS e", params)["e"]


def onboarding(conn: psycopg.Connection, user: User) -> dict:
    o = user.org_id
    people = all_(conn, "SELECT id, role FROM users WHERE organization_id = %s", (o,))
    steps = [
        {"key": "reviewer", "title": "Add a reviewer", "detail": "Someone other than the expert must verify knowledge.", "href": "/admin",
         "done": any(u["role"] in ("Reviewer", "Manager") or (u["role"] == "Admin" and u["id"] != user.id) for u in people)},
        {"key": "successor", "title": "Add a successor", "detail": "The person who will take over the knowledge.", "href": "/admin",
         "done": any(u["role"] == "Successor" for u in people)},
        {"key": "interview", "title": "Capture knowledge in an interview", "detail": "Text or voice. A handover document is generated at the end.", "href": "/interview",
         "done": _exists(conn, "SELECT 1 FROM interviews WHERE organization_id = %s AND status = 'Completed'", (o,))},
        {"key": "verify", "title": "Verify a knowledge item", "detail": "A reviewer approves it in the review queue.", "href": "/review",
         "done": _exists(conn, "SELECT 1 FROM knowledge_items WHERE organization_id = %s AND status = 'Verified'", (o,))},
        {"key": "evidence", "title": "Upload supporting evidence", "detail": "Link a document to a knowledge item.", "href": "/documents",
         "done": _exists(conn, "SELECT 1 FROM document_links l JOIN documents d ON d.id = l.document_id WHERE d.organization_id = %s", (o,))},
        {"key": "transfer", "title": "Plan a transfer", "detail": "Assign a successor and a task sequence.", "href": "/transfers",
         "done": _exists(conn, "SELECT 1 FROM transfer_plans WHERE organization_id = %s", (o,))},
        {"key": "ask", "title": "Ask the assistant", "detail": "Get a cited answer from verified knowledge.", "href": "/assistant",
         "done": _exists(conn, "SELECT 1 FROM audit_events WHERE organization_id = %s AND action = 'Assistant query'", (o,))},
    ]
    completed = sum(1 for s in steps if s["done"])
    return {"steps": steps, "completed": completed, "total": len(steps), "done": completed == len(steps)}


@router.get("/dashboard/summary")
def summary(user: User = Depends(current_user)):
    with tx() as conn:
        items = all_(
            conn,
            "SELECT area, status, verified_at FROM knowledge_items WHERE organization_id = %s AND status NOT IN ('Archived','Rejected')",
            (user.org_id,),
        )
        risks = compute_risks(conn, user)
        verified = sum(1 for k in items if k["status"] == "Verified")
        avg_risk = sum(r["score"] for r in risks) / len(risks) if risks else 0
        cutoff = now() - timedelta(days=30)
        recent = sum(1 for k in items if k["verified_at"] and k["verified_at"] > cutoff)
        active = one(conn, "SELECT count(*) AS n FROM transfer_plans WHERE organization_id = %s AND status <> 'Verified'", (user.org_id,))["n"]
        return {
            "areas": len({k["area"] for k in items}),
            "items": len(items),
            "verified": verified,
            "criticalRisks": sum(1 for r in risks if r["level"] == "Critical"),
            "activeTransfers": int(active),
            "healthScore": js_round(verified / max(1, len(items)) * 50 + (100 - avg_risk) * 0.5),
            "healthDelta": recent,
            "reviewCount": sum(1 for k in items if k["status"] == "Review"),
            "onboarding": onboarding(conn, user),
        }


@router.get("/activity")
def activity(user: User = Depends(current_user)):
    with tx() as conn:
        rows = all_(
            conn,
            "SELECT id, action, detail, tone, created_at FROM audit_events WHERE organization_id = %s ORDER BY created_at DESC, id DESC LIMIT 15",
            (user.org_id,),
        )
    return [{"id": a["id"], "title": a["action"], "detail": a["detail"], "time": relative(a["created_at"]), "tone": a["tone"]} for a in rows]
