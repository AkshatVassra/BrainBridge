"""PostgreSQL access: one connection per request, explicit transactions, dict rows."""
from __future__ import annotations

import os
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

_SCHEMA = (Path(__file__).parent / "schema.sql").read_text(encoding="utf8")
_lock = threading.Lock()
_ready = False
_url: str | None = None


def database_url() -> str:
    """DATABASE_URL (or the Neon/Vercel POSTGRES_URL). Locally, falls back to an embedded PostgreSQL."""
    global _url
    if _url:
        return _url
    url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if not url:
        import pgserver  # dev-only dependency: embedded PostgreSQL with pgvector

        data_dir = os.environ.get("BRAINBRIDGE_PGDATA", str(Path(__file__).resolve().parents[1] / ".pgdata"))
        url = pgserver.get_server(data_dir, cleanup_mode=None).get_uri()
    _url = url
    return url


def connect() -> psycopg.Connection:
    return psycopg.connect(database_url(), row_factory=dict_row, autocommit=False, prepare_threshold=None)


def ensure_ready() -> None:
    """Create the schema and seed demo data once per process."""
    global _ready
    if _ready:
        return
    with _lock:
        if _ready:
            return
        with connect() as conn:
            conn.execute("SELECT pg_advisory_lock(424242)")
            try:
                conn.execute(_SCHEMA)
                from .seed import seed_if_empty

                seed_if_empty(conn)
                conn.commit()
            finally:
                conn.execute("SELECT pg_advisory_unlock(424242)")
                conn.commit()
        _ready = True


@contextmanager
def tx() -> Iterator[psycopg.Connection]:
    """A transaction: commits on success, rolls back on any error."""
    ensure_ready()
    conn = connect()
    try:
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def one(conn: psycopg.Connection, sql: str, params: Any = ()) -> dict | None:
    return conn.execute(sql, params).fetchone()


def all_(conn: psycopg.Connection, sql: str, params: Any = ()) -> list[dict]:
    return conn.execute(sql, params).fetchall()


def jsonb(value: Any) -> Jsonb:
    return Jsonb(value)
