"""Successor transfer plans: port of list/create/updateTask/verify."""
from __future__ import annotations

import math
from datetime import timedelta

import psycopg
from fastapi import APIRouter, Body, Depends

from ..common import PLANNERS, REVIEWERS, HttpError, User, audit, current_user, fmt_date, name_of, new_id, now, require_role
from ..db import all_, one, tx
from .auth import js_str
from .risk import compute_risks, js_round

router = APIRouter(prefix="/api")

TASK_STATUSES = ["Pending", "In Progress", "Completed"]


def _tasks(conn: psycopg.Connection, plan_id: str) -> list[dict]:
    rows = all_(conn, "SELECT id, title, status, evidence FROM transfer_tasks WHERE transfer_plan_id = %s ORDER BY position, id", (plan_id,))
    out = []
    for r in rows:
        t = {"id": r["id"], "title": r["title"], "status": r["status"]}
        if r["evidence"] is not None:
            t["evidence"] = r["evidence"]
        out.append(t)
    return out


def serialize(conn: psycopg.Connection, t: dict) -> dict:
    tasks = _tasks(conn, t["id"])
    done = sum(1 for x in tasks if x["status"] == "Completed")
    return {
        "id": t["id"],
        "title": t["title"],
        "area": t["area"],
        "owner": name_of(conn, t["owner_id"]),
        "ownerId": t["owner_id"],
        "successor": name_of(conn, t["successor_id"]),
        "successorId": t["successor_id"],
        "status": t["status"],
        "progress": js_round(done / len(tasks) * 100) if tasks else 0,
        "due": fmt_date(t["due"]),
        "taskCount": len(tasks),
        "completedTasks": done,
        "tasks": tasks,
        "readinessNote": t["readiness_note"],
        "verifiedBy": name_of(conn, t["verified_by"]) if t["verified_by"] else None,
    }


def _find(conn, user: User, transfer_id: str) -> dict:
    t = one(conn, "SELECT * FROM transfer_plans WHERE id = %s AND organization_id = %s FOR UPDATE", (transfer_id, user.org_id))
    if not t:
        raise HttpError(404, "Transfer not found")
    return t


@router.get("/transfers")
def list_transfers(user: User = Depends(current_user)):
    with tx() as conn:
        rows = all_(conn, "SELECT * FROM transfer_plans WHERE organization_id = %s ORDER BY created_at DESC", (user.org_id,))
        return [serialize(conn, t) for t in rows]


@router.post("/transfers", status_code=201)
def create_transfer(body: dict = Body(default={}), user: User = Depends(current_user)):
    require_role(user, PLANNERS, "create transfer plans")
    with tx() as conn:
        org_users = all_(conn, "SELECT id, name FROM users WHERE organization_id = %s ORDER BY created_at, id", (user.org_id,))
        successor = next((u for u in org_users if u["id"] == body.get("successorId")), None) or next(
            (u for u in org_users if u["name"].lower() == js_str(body.get("successor")).strip().lower()), None
        )
        if not successor:
            raise HttpError(422, "Successor must be a user in your organization.")
        owner = next((u for u in org_users if u["id"] == body.get("ownerId")), None)
        area = body.get("area") or None
        if not area and owner:
            row = one(
                conn,
                "SELECT area FROM knowledge_items WHERE owner_id = %s AND organization_id = %s ORDER BY created_at, id LIMIT 1",
                (owner["id"], user.org_id),
            )
            area = row["area"] if row else None
        area = js_str(area) if area else "General"
        if owner:
            owner_id = owner["id"]
        else:
            risk = next((r for r in compute_risks(conn, user) if r["area"] == area), None)
            owner_id = (risk and risk["ownerId"]) or user.id
        if owner_id == successor["id"]:
            raise HttpError(422, "Owner and successor must be different people.")
        title = js_str(body.get("title")).strip() or f"{area} continuity"

        area_items = all_(
            conn,
            """SELECT title, gaps FROM knowledge_items WHERE organization_id = %s AND area = %s AND status <> 'Rejected'
               ORDER BY created_at, id""",
            (user.org_id, area),
        )
        titles = [f"Kick-off: {name_of(conn, owner_id)} walks {successor['name']} through {area}"]
        titles += [f'Study and explain "{k["title"]}"' for k in area_items[:4]]
        titles += [f"Close gap: {k['gaps'][0]}" for k in [k for k in area_items if k["gaps"]][:2]]
        titles.append(f"{successor['name']} runs a supervised dry-run with evidence")

        due_days = body.get("dueDays")
        try:
            due_days = 30 if due_days is None else float(due_days)
            if math.isnan(due_days) or math.isinf(due_days):
                raise ValueError
        except (TypeError, ValueError):
            raise HttpError(422, "dueDays must be a number.")
        tid = new_id("t")
        conn.execute(
            """INSERT INTO transfer_plans (id, organization_id, title, area, owner_id, successor_id, status, due, created_at)
               VALUES (%s,%s,%s,%s,%s,%s,'Planned',%s,%s)""",
            (tid, user.org_id, title, area, owner_id, successor["id"], now() + timedelta(days=due_days), now()),
        )
        for pos, task_title in enumerate(titles):
            conn.execute(
                "INSERT INTO transfer_tasks (id, transfer_plan_id, position, title, status) VALUES (%s,%s,%s,%s,'Pending')",
                (new_id("tt"), tid, pos, task_title),
            )
        audit(conn, user.org_id, user.id, "Transfer planned", f"{successor['name']} assigned as successor for {area}", "violet")
        return serialize(conn, one(conn, "SELECT * FROM transfer_plans WHERE id = %s", (tid,)))


@router.patch("/transfers/{transfer_id}/tasks/{task_id}")
def update_task(transfer_id: str, task_id: str, body: dict = Body(default={}), user: User = Depends(current_user)):
    status = body.get("status")
    evidence = body.get("evidence")
    with tx() as conn:
        t = _find(conn, user, transfer_id)
        if user.id not in (t["successor_id"], t["owner_id"]):
            require_role(user, PLANNERS, "update tasks on this transfer")
        if t["status"] == "Verified":
            raise HttpError(409, "Transfer is already verified.")
        task = one(conn, "SELECT * FROM transfer_tasks WHERE id = %s AND transfer_plan_id = %s", (task_id, transfer_id))
        if not task:
            raise HttpError(404, "Task not found")
        if status not in TASK_STATUSES:
            raise HttpError(400, "Invalid status")
        if evidence:
            conn.execute("UPDATE transfer_tasks SET status = %s, evidence = %s WHERE id = %s", (status, js_str(evidence), task_id))
        else:
            conn.execute("UPDATE transfer_tasks SET status = %s WHERE id = %s", (status, task_id))
        statuses = [r["status"] for r in all_(conn, "SELECT status FROM transfer_tasks WHERE transfer_plan_id = %s", (transfer_id,))]
        if all(s == "Completed" for s in statuses):
            new_status = "Ready for verification"
        elif any(s != "Pending" for s in statuses):
            new_status = "In Progress"
        else:
            new_status = "Planned"
        conn.execute("UPDATE transfer_plans SET status = %s WHERE id = %s", (new_status, transfer_id))
        if status == "Completed":
            audit(conn, user.org_id, user.id, "Transfer task completed", f"{user.name}: {task['title']}", "info")
        return serialize(conn, {**t, "status": new_status})


@router.post("/transfers/{transfer_id}/verify", status_code=201)
def verify_transfer(transfer_id: str, body: dict = Body(default={}), user: User = Depends(current_user)):
    require_role(user, REVIEWERS, "verify successor readiness")
    note = js_str(body.get("note")).strip()
    with tx() as conn:
        t = _find(conn, user, transfer_id)
        if one(conn, "SELECT 1 AS x FROM transfer_tasks WHERE transfer_plan_id = %s AND status <> 'Completed' LIMIT 1", (transfer_id,)):
            raise HttpError(409, "All tasks must be completed before readiness can be verified.")
        if not note:
            raise HttpError(422, "Describe the evidence of readiness.")
        conn.execute(
            "UPDATE transfer_plans SET status = 'Verified', readiness_note = %s, verified_by = %s WHERE id = %s",
            (note, user.id, transfer_id),
        )
        audit(conn, user.org_id, user.id, "Successor verified",
              f"{name_of(conn, t['successor_id'])} is verified ready for {t['area']}", "success")
        return serialize(conn, {**t, "status": "Verified", "readiness_note": note, "verified_by": user.id})
