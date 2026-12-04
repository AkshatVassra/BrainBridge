"""Sign-in, sign-up, sessions, people management, demo reset and health (port of auth/session/users/admin/healthz routes)."""
from __future__ import annotations

import os
import re

from .. import ai_provider
from fastapi import APIRouter, Body, Depends
from fastapi.responses import JSONResponse

from .. import embeddings
from ..common import ROLES, HttpError, User, audit, current_user, new_id, now, org_settings, require_role
from ..db import all_, one, tx
from ..security import SESSION_COOKIE, SESSION_DAYS, create_session_token, hash_password, verify_password

router = APIRouter(prefix="/api")

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def js_str(v) -> str:
    if v is None:
        return ""
    if v is True:
        return "true"
    if v is False:
        return "false"
    return str(v)


def session_info(conn, user_id: str) -> dict:
    u = one(conn, "SELECT id, organization_id, name, email, role, team FROM users WHERE id = %s", (user_id,))
    org = one(conn, "SELECT id, name, plan FROM organizations WHERE id = %s", (u["organization_id"],))
    return {
        "user": {"id": u["id"], "name": u["name"], "email": u["email"], "role": u["role"], "team": u["team"]},
        "org": {"id": org["id"], "name": org["name"], "plan": org["plan"]},
        "settings": org_settings(conn, org["id"]),
    }


def _with_cookie(data: dict, user_id: str, status: int) -> JSONResponse:
    res = JSONResponse(data, status_code=status)
    res.set_cookie(
        SESSION_COOKIE, create_session_token(user_id), httponly=True, samesite="lax",
        secure=bool(os.environ.get("VERCEL")), path="/", max_age=SESSION_DAYS * 86_400,
    )
    return res


def _validate_account(conn, body: dict) -> tuple[str, str, str]:
    name = js_str(body.get("name")).strip()
    email = js_str(body.get("email")).strip().lower()
    password = js_str(body.get("password"))
    if len(name) < 2:
        raise HttpError(422, "Enter your full name.")
    if not EMAIL_RE.match(email):
        raise HttpError(422, "Enter a valid email address.")
    if len(password) < 8:
        raise HttpError(422, "Password must be at least 8 characters.")
    if one(conn, "SELECT 1 AS x FROM users WHERE lower(email) = %s", (email,)):
        raise HttpError(409, "An account with this email already exists.")
    return name, email, password


def _public(u: dict) -> dict:
    return {"id": u["id"], "name": u["name"], "email": u["email"], "role": u["role"], "team": u["team"]}


@router.post("/auth/login")
def login(body: dict = Body(default={})):
    email = js_str(body.get("email")).strip().lower()
    with tx() as conn:
        u = one(conn, "SELECT id, password_hash FROM users WHERE lower(email) = %s", (email,))
        if not u or not verify_password(js_str(body.get("password")), u["password_hash"]):
            raise HttpError(401, "Incorrect email or password.")
        info = session_info(conn, u["id"])
    return _with_cookie(info, u["id"], 200)


@router.post("/auth/signup", status_code=201)
def signup(body: dict = Body(default={})):
    with tx() as conn:
        name, email, password = _validate_account(conn, body)
        org_name = js_str(body.get("organization")).strip()
        if len(org_name) < 2:
            raise HttpError(422, "Enter your organization name.")
        org_id, user_id = new_id("org"), new_id("u")
        conn.execute("INSERT INTO organizations (id, name, plan) VALUES (%s, %s, 'Trial')", (org_id, org_name))
        conn.execute(
            "INSERT INTO users (id, organization_id, name, email, role, team, password_hash) VALUES (%s,%s,%s,%s,'Admin','Administration',%s)",
            (user_id, org_id, name, email, hash_password(password)),
        )
        audit(conn, org_id, user_id, "Organization created", f"{name} created {org_name}", "success")
        info = session_info(conn, user_id)
    return _with_cookie(info, user_id, 201)


@router.post("/auth/logout")
def logout():
    res = JSONResponse({"ok": True}, status_code=200)
    res.set_cookie(SESSION_COOKIE, "", httponly=True, path="/", max_age=0)
    return res


@router.get("/session")
def session(user: User = Depends(current_user)):
    with tx() as conn:
        return session_info(conn, user.id)


@router.get("/users")
def list_users(user: User = Depends(current_user)):
    with tx() as conn:
        rows = all_(
            conn,
            """SELECT u.id, u.organization_id, u.name, u.email, u.role, u.team,
                      (SELECT count(*) FROM knowledge_items k WHERE k.owner_id = u.id AND k.organization_id = %s) AS owned
               FROM users u WHERE u.organization_id = %s ORDER BY u.created_at, u.id""",
            (user.org_id, user.org_id),
        )
    return [
        {"id": r["id"], "orgId": r["organization_id"], "name": r["name"], "email": r["email"], "role": r["role"],
         "team": r["team"], "ownedItems": int(r["owned"])}
        for r in rows
    ]


@router.post("/users", status_code=201)
def add_user(body: dict = Body(default={}), user: User = Depends(current_user)):
    require_role(user, ["Admin"], "add people")
    with tx() as conn:
        name, email, password = _validate_account(conn, body)
        role = body.get("role") if body.get("role") in ROLES else "Employee"
        team = js_str(body.get("team")).strip() or "General"
        uid = new_id("u")
        conn.execute(
            "INSERT INTO users (id, organization_id, name, email, role, team, password_hash) VALUES (%s,%s,%s,%s,%s,%s,%s)",
            (uid, user.org_id, name, email, role, team, hash_password(password)),
        )
        audit(conn, user.org_id, user.id, "Teammate added", f"{name} joined as {role}", "violet")
    return {"id": uid, "name": name, "email": email, "role": role, "team": team}


def _admin_count(conn, org_id: str) -> int:
    return one(conn, "SELECT count(*) AS n FROM users WHERE organization_id = %s AND role = 'Admin'", (org_id,))["n"]


@router.patch("/users/{target_id}")
def set_user_role(target_id: str, body: dict = Body(default={}), user: User = Depends(current_user)):
    require_role(user, ["Admin"], "change roles")
    role = body.get("role")
    with tx() as conn:
        target = one(conn, "SELECT * FROM users WHERE id = %s AND organization_id = %s FOR UPDATE", (target_id, user.org_id))
        if not target:
            raise HttpError(404, "User not found")
        if role not in ROLES:
            raise HttpError(422, "Unknown role.")
        if target["role"] == "Admin" and role != "Admin" and _admin_count(conn, user.org_id) <= 1:
            raise HttpError(422, "The organization needs at least one Admin.")
        conn.execute("UPDATE users SET role = %s WHERE id = %s", (role, target_id))
        audit(conn, user.org_id, user.id, "Role changed", f"{target['name']} is now {role}", "violet")
    return _public({**target, "role": role})


@router.delete("/users/{target_id}")
def remove_user(target_id: str, user: User = Depends(current_user)):
    require_role(user, ["Admin"], "remove people")
    if target_id == user.id:
        raise HttpError(422, "You cannot remove yourself.")
    with tx() as conn:
        target = one(conn, "SELECT * FROM users WHERE id = %s AND organization_id = %s FOR UPDATE", (target_id, user.org_id))
        if not target:
            raise HttpError(404, "User not found")
        if target["role"] == "Admin" and _admin_count(conn, user.org_id) <= 1:
            raise HttpError(422, "The organization needs at least one Admin.")
        conn.execute("DELETE FROM users WHERE id = %s", (target_id,))
        audit(conn, user.org_id, user.id, "Person removed", f"{target['name']} was removed from the workspace", "critical")
    return {"ok": True}


@router.post("/admin/reset", status_code=201)
def admin_reset(user: User = Depends(current_user)):
    from ..seed import DEMO_ORG_IDS, reset_demo

    require_role(user, ["Admin"], "reset the demo data")
    if user.org_id not in DEMO_ORG_IDS:
        raise HttpError(403, "Only the demo organizations can be reset.")
    with tx() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(424243)")
        reset_demo(conn)
    return {"ok": True}


@router.get("/healthz")
def healthz():
    with tx() as conn:
        ext = one(conn, "SELECT extversion FROM pg_extension WHERE extname = 'vector'")
        orgs = one(conn, "SELECT count(*) AS n FROM organizations")["n"]
        knowledge = one(conn, "SELECT count(*) AS n FROM knowledge_items")["n"]
    return {
        "status": "healthy",
        "timestamp": now().isoformat().replace("+00:00", "Z"),
        "storage": "postgresql",
        "database": f"pgvector {ext['extversion'] if ext else 'unavailable'}",
        "providers": {
            "interview": (f"{ai_provider.configured()} + bb-rules-engine v1.0 fallback" if ai_provider.configured() else "bb-rules-engine v1.0 (no LLM key set)"),
            "retrieval": "bb-hybrid v2 (lexical + pgvector, permission-aware)",
            "embeddings": embeddings.MODEL,
        },
        "counts": {"orgs": orgs, "knowledge": knowledge},
    }
