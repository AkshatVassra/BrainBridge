"""Passwords (scrypt) and signed session tokens.

Formats match the original TypeScript backend exactly, so existing password
hashes and session cookies stay valid after the switch:
  password: "scrypt$<salt hex>$<hash hex>"  (N=16384, r=8, p=1, 32 bytes; salt used as UTF-8 text)
  session:  "<userId>.<expiryMs>.<base64url HMAC-SHA256>"
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import time

SESSION_COOKIE = "bb_session"
SESSION_DAYS = 7


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=32)
    return f"scrypt${salt}${digest.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    _, salt, expected = parts
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=32)
    return hmac.compare_digest(digest.hex(), expected)


def _secret() -> bytes:
    if os.environ.get("AUTH_SECRET"):
        return os.environ["AUTH_SECRET"].encode()
    if os.environ.get("BLOB_READ_WRITE_TOKEN"):
        # Same derivation as the TypeScript backend, so sessions survive the migration.
        return hashlib.sha256(f"bb-session:{os.environ['BLOB_READ_WRITE_TOKEN']}".encode()).hexdigest().encode()
    if os.environ.get("VERCEL"):
        raise RuntimeError("Set AUTH_SECRET in production")
    return b"brainbridge-local-dev-secret"


def _sign(payload: str) -> str:
    mac = hmac.new(_secret(), payload.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(mac).rstrip(b"=").decode()


def create_session_token(user_id: str) -> str:
    payload = f"{user_id}.{int(time.time() * 1000) + SESSION_DAYS * 86_400_000}"
    return f"{payload}.{_sign(payload)}"


def read_session_token(token: str | None) -> str | None:
    if not token:
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    user_id, exp, sig = parts
    if not hmac.compare_digest(sig, _sign(f"{user_id}.{exp}")):
        return None
    try:
        if int(exp) < time.time() * 1000:
            return None
    except ValueError:
        return None
    return user_id
