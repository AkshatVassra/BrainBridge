"""Explainable knowledge-loss risk per area: port of computeRisks."""
from __future__ import annotations

import math
import re

import psycopg
from fastapi import APIRouter, Depends

from ..common import User, current_user, now
from ..db import all_, tx

router = APIRouter(prefix="/api")

DAY_S = 86_400


def js_round(x: float) -> int:
    """JavaScript Math.round (half rounds up)."""
    return int(math.floor(x + 0.5))


def compute_risks(conn: psycopg.Connection, user: User) -> list[dict]:
    items = all_(
        conn,
        """SELECT id, area, owner_id, status, coverage, gaps, verified_at, updated_at FROM knowledge_items
           WHERE organization_id = %s AND status NOT IN ('Archived','Rejected') ORDER BY created_at, id""",
        (user.org_id,),
    )
    transfers = all_(
        conn,
        "SELECT title, area, status, successor_id FROM transfer_plans WHERE organization_id = %s ORDER BY created_at, id",
        (user.org_id,),
    )
    names = {r["id"]: r["name"] for r in all_(conn, "SELECT id, name FROM users WHERE organization_id = %s", (user.org_id,))}
    name_of = lambda uid: names.get(uid, "Unassigned") if uid else "Unassigned"  # noqa: E731
    t_now = now()

    areas: list[str] = []
    for k in items:
        if k["area"] not in areas:
            areas.append(k["area"])

    out = []
    for area in areas:
        in_area = [k for k in items if k["area"] == area]
        by_owner: dict = {}
        for k in in_area:
            by_owner[k["owner_id"]] = by_owner.get(k["owner_id"], 0) + 1
        top_owner, top_count = sorted(by_owner.items(), key=lambda e: -e[1])[0]
        verified_successors = [t["successor_id"] for t in transfers if t["area"] == area and t["status"] == "Verified"]
        active = next((t for t in transfers if t["area"] == area and t["status"] != "Verified"), None)
        experts: list = list(by_owner.keys())
        for sid in verified_successors:
            if sid not in experts:
                experts.append(sid)

        n = len(in_area)
        expertise = js_round(top_count / n * 100)
        documentation = js_round(100 - sum(k["coverage"] for k in in_area) / n)
        fresh_sum = 0.0
        for k in in_area:
            if k["status"] == "Outdated":
                fresh_sum += 100
            else:
                ref = k["verified_at"] or k["updated_at"]
                fresh_sum += min(100, (t_now - ref).total_seconds() / DAY_S / 90 * 100)
        freshness = js_round(fresh_sum / n)
        backup = 100 if len(experts) <= 1 else 45 if len(experts) == 2 else 15
        if active and len(experts) <= 1:
            backup -= 20

        score = js_round(expertise * 0.3 + documentation * 0.2 + freshness * 0.2 + backup * 0.3)
        level = "Critical" if score >= 70 else "High" if score >= 55 else "Medium" if score >= 35 else "Low"
        owner_name = name_of(top_owner)

        reasons: list[str] = []
        if expertise >= 60:
            reasons.append(f"{owner_name} owns {top_count} of {n} items ({expertise}%) in this area.")
        if len(experts) <= 1:
            reasons.append("No second expert or verified successor exists.")
        if active:
            reasons.append(f"Transfer \"{active['title']}\" is {active['status'].lower()} — risk drops when it is verified.")
        if documentation >= 30:
            reasons.append(f"Average documentation coverage is only {100 - documentation}%.")
        stale = [
            k for k in in_area
            if k["status"] == "Outdated" or (k["verified_at"] and (t_now - k["verified_at"]).total_seconds() > 60 * DAY_S)
        ]
        if stale:
            reasons.append(f"{len(stale)} item(s) are outdated or not re-verified in 60+ days.")
        gaps = sum(len(k["gaps"] or []) for k in in_area)
        if gaps:
            reasons.append(f"{gaps} open knowledge gap(s) were detected in interviews.")
        if not reasons:
            reasons.append("Knowledge is spread across experts, documented and fresh.")

        suffix = "is resilient" if level == "Low" else "knowledge concentration" if expertise >= 60 else "continuity gaps"
        out.append({
            "id": "risk-" + re.sub(r"[^a-z0-9]+", "-", area.lower()),
            "title": f"{area} {suffix}",
            "owner": owner_name,
            "ownerId": top_owner,
            "level": level,
            "score": score,
            "area": area,
            "summary": reasons[0],
            "factors": {"expertise": expertise, "documentation": documentation, "freshness": freshness, "backup": max(0, backup)},
            "reasons": reasons,
            "itemCount": n,
            "experts": [name_of(e) for e in experts],
        })
    out.sort(key=lambda r: -r["score"])
    return out


@router.get("/risks")
def risks(user: User = Depends(current_user)):
    with tx() as conn:
        return compute_risks(conn, user)
