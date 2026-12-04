"""Shared helpers for every service: errors, auth dependency, roles, formatting, audit."""
from __future__ import annotations

import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import psycopg
from fastapi import Request

from .db import one, tx
from .security import SESSION_COOKIE, read_session_token

ROLES = ["Admin", "Manager", "Reviewer", "Employee", "Successor", "HR"]
REVIEWERS = ["Reviewer", "Manager", "Admin"]
PLANNERS = ["Manager", "HR", "Admin"]
DAY = timedelta(days=1)

DEFAULT_ORG_SETTINGS: dict[str, Any] = {
    "reviewIntervalDays": 90,
    "showCitations": True,
    "allowResume": True,
    "defaultInterviewMode": "text",
    "requireReviewNote": False,
}


class HttpError(Exception):
    """Mapped to {"error": message} with the given status by main.py."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass
class User:
    id: str
    org_id: str
    name: str
    email: str
    role: str
    team: str


def current_user(request: Request) -> User:
    """FastAPI dependency: the signed-in user. The org always comes from the user, never the client."""
    user_id = read_session_token(request.cookies.get(SESSION_COOKIE))
    if not user_id:
        raise HttpError(401, "Please sign in.")
    with tx() as conn:
        row = one(conn, "SELECT id, organization_id, name, email, role, team FROM users WHERE id = %s", (user_id,))
    if not row:
        raise HttpError(401, "Please sign in.")
    return User(row["id"], row["organization_id"], row["name"], row["email"], row["role"], row["team"])


def require_role(user: User, roles: list[str], action: str) -> None:
    if user.role not in roles:
        raise HttpError(403, f"{user.role} role cannot {action}. Requires: {', '.join(roles)}.")


def new_id(prefix: str) -> str:
    ms = int(time.time() * 1000)
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    base36 = ""
    while ms:
        ms, r = divmod(ms, 36)
        base36 = digits[r] + base36
    return f"{prefix}-{base36}{secrets.token_hex(2)}"


def now() -> datetime:
    return datetime.now(timezone.utc)


def relative(dt: datetime | None) -> str:
    if dt is None:
        return ""
    mins = round((now() - dt).total_seconds() / 60)
    if mins < 1:
        return "just now"
    if mins < 60:
        return f"{mins} min ago"
    hours = round(mins / 60)
    if hours < 24:
        return f"{hours} hour{'' if hours == 1 else 's'} ago"
    days = round(hours / 24)
    if days == 1:
        return "Yesterday"
    return f"{days} days ago"


def fmt_date(dt: datetime | None) -> str | None:
    """Same output as JS toLocaleDateString('en-US', {month:'short', day:'2-digit', year:'numeric'})."""
    if dt is None:
        return None
    return dt.astimezone(timezone.utc).strftime("%b %d, %Y")


def name_of(conn: psycopg.Connection, user_id: str | None) -> str:
    if not user_id:
        return "Unassigned"
    row = one(conn, "SELECT name FROM users WHERE id = %s", (user_id,))
    return row["name"] if row else "Unassigned"


def org_settings(conn: psycopg.Connection, org_id: str) -> dict[str, Any]:
    row = one(conn, "SELECT settings FROM organizations WHERE id = %s", (org_id,))
    return {**DEFAULT_ORG_SETTINGS, **((row or {}).get("settings") or {})}


def can_see_restricted(user: User, item: dict) -> bool:
    """item is a knowledge_items row (needs confidentiality, owner_id)."""
    return item["confidentiality"] != "Restricted" or item["owner_id"] == user.id or user.role in ("Admin", "Manager", "Reviewer")


def visibility_sql(user: User, alias: str = "k") -> tuple[str, tuple]:
    """SQL fragment enforcing tenant + confidentiality on knowledge_items. Used by every read path, including RAG."""
    if user.role in ("Admin", "Manager", "Reviewer"):
        return f"{alias}.organization_id = %s", (user.org_id,)
    return f"{alias}.organization_id = %s AND ({alias}.confidentiality <> 'Restricted' OR {alias}.owner_id = %s)", (user.org_id, user.id)


def audit(conn: psycopg.Connection, org_id: str, actor_id: str | None, action: str, detail: str, tone: str = "info") -> None:
    conn.execute(
        "INSERT INTO audit_events (id, organization_id, actor_id, action, detail, tone) VALUES (%s, %s, %s, %s, %s, %s)",
        (new_id("a"), org_id, actor_id, action, detail, tone),
    )
