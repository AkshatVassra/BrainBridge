"""Workspace (organization) settings: port of getOrg / updateOrg."""
from __future__ import annotations

from fastapi import APIRouter, Body, Depends

from ..common import DEFAULT_ORG_SETTINGS, HttpError, User, audit, current_user, org_settings, require_role
from ..db import jsonb, one, tx
from .auth import js_str

router = APIRouter(prefix="/api")

INTERVALS = [30, 60, 90, 180]


def _js_number(v):
    if isinstance(v, bool):
        return 1 if v else 0
    if isinstance(v, (int, float)):
        return v
    if v is None:
        return 0
    try:
        s = str(v).strip()
        return float(s) if s else 0
    except (ValueError, TypeError):
        return float("nan")


def _js_bool(v) -> bool:
    if isinstance(v, (list, dict)):
        return True
    return bool(v)


@router.get("/org")
def get_org(user: User = Depends(current_user)):
    with tx() as conn:
        org = one(conn, "SELECT id, name, plan FROM organizations WHERE id = %s", (user.org_id,))
        o = user.org_id
        stats = one(
            conn,
            """SELECT (SELECT count(*) FROM users WHERE organization_id = %s) AS people,
                      (SELECT count(*) FROM knowledge_items WHERE organization_id = %s AND status NOT IN ('Archived','Rejected')) AS items,
                      (SELECT count(*) FROM documents WHERE organization_id = %s) AS documents,
                      (SELECT count(*) FROM interviews WHERE organization_id = %s) AS interviews""",
            (o, o, o, o),
        )
        return {
            "org": {"id": org["id"], "name": org["name"], "plan": org["plan"]},
            "settings": org_settings(conn, o),
            "stats": {k: int(stats[k]) for k in ("people", "items", "documents", "interviews")},
        }


@router.patch("/org")
def update_org(body: dict = Body(default={}), user: User = Depends(current_user)):
    require_role(user, ["Admin"], "change workspace settings")
    with tx() as conn:
        org = one(conn, "SELECT id, name, plan, settings FROM organizations WHERE id = %s FOR UPDATE", (user.org_id,))
        changes: list[str] = []
        name = org["name"]
        if "name" in body:
            new_name = ("null" if body["name"] is None else js_str(body["name"])).strip()
            if len(new_name) < 2 or len(new_name) > 80:
                raise HttpError(422, "Organization name must be 2-80 characters.")
            if new_name != name:
                changes.append(f"renamed to {new_name}")
            name = new_name
        s = body.get("settings") or {}
        if not isinstance(s, dict):
            s = {}
        current = {**DEFAULT_ORG_SETTINGS, **(org["settings"] or {})}
        nxt = dict(org["settings"] or {})
        if "reviewIntervalDays" in s:
            n = _js_number(s["reviewIntervalDays"])
            if n not in INTERVALS:
                raise HttpError(422, "Review interval must be 30, 60, 90 or 180 days.")
            nxt["reviewIntervalDays"] = int(n)
        for key in ("showCitations", "allowResume", "requireReviewNote"):
            if key in s:
                nxt[key] = _js_bool(s[key])
        if "defaultInterviewMode" in s:
            mode = s["defaultInterviewMode"]
            if (("null" if mode is None else js_str(mode)) not in ("text", "voice")):
                raise HttpError(422, "Interview mode must be text or voice.")
            nxt["defaultInterviewMode"] = mode
        for key in DEFAULT_ORG_SETTINGS:
            if nxt.get(key) is not None and nxt[key] != current[key]:
                changes.append(f"{key} → {js_str(nxt[key])}")
        conn.execute("UPDATE organizations SET name = %s, settings = %s WHERE id = %s", (name, jsonb(nxt), user.org_id))
        if changes:
            audit(conn, user.org_id, user.id, "Settings updated", f"{user.name}: {', '.join(changes)}", "violet")
        return {"org": {"id": org["id"], "name": name, "plan": org["plan"]}, "settings": org_settings(conn, user.org_id)}
