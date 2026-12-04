"""Embeddings + pgvector retrieval.

Provider interface: `embed(texts) -> list[list[float]]` plus a model/version
string stored on every row. The default provider is a deterministic, local
feature-hashing embedder (unigrams + bigrams, signed hashing, L2-normalised),
so the system runs without any external AI key. A neural provider can replace
it by implementing the same function and model name; existing rows are then
re-indexed because the model string differs.
"""
from __future__ import annotations

import hashlib
import math
import re

import psycopg

from .common import User, visibility_sql

DIM = 256
MODEL = "bb-hash-embed v1 (256d, uni+bigram)"

_STOP = set(
    "a an the and or of to in on for is are was be how do does what who when where why which with i we you it this that my our me can should from at by as if".split()
)


def tokens(text: str) -> list[str]:
    """Same normalisation as the lexical retriever (lowercase, strip punctuation, crude stemming)."""
    words = re.sub(r"[^a-z0-9$ ]+", " ", text.lower()).split()
    return [re.sub(r"(ing|ed|es|s)$", "", w) for w in words if len(w) > 1 and w not in _STOP]


def _bucket(feature: str) -> tuple[int, float]:
    h = hashlib.blake2b(feature.encode(), digest_size=8).digest()
    n = int.from_bytes(h, "little")
    return n % DIM, (1.0 if (n >> 63) & 1 else -1.0)


def embed(texts: list[str]) -> list[list[float]]:
    out = []
    for text in texts:
        vec = [0.0] * DIM
        toks = tokens(text)
        feats = toks + [f"{a}_{b}" for a, b in zip(toks, toks[1:])]
        for f in feats:
            i, sign = _bucket(f)
            vec[i] += sign * (0.6 if "_" in f else 1.0)
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        out.append([v / norm for v in vec])
    return out


def _literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in vec) + "]"


def chunks_for(item: dict) -> list[str]:
    """One chunk for the summary, one per group of steps/exceptions: small, citable units."""
    head = f"{item['title']}. {item['area']}. {item['description']}"
    parts = [head]
    steps = list(item.get("steps") or [])
    for i in range(0, len(steps), 4):
        parts.append(f"{item['title']} steps: " + " ".join(steps[i : i + 4]))
    exc = list(item.get("exceptions") or []) + list(item.get("contacts") or [])
    if exc:
        parts.append(f"{item['title']} exceptions and contacts: " + " ".join(exc))
    return parts


def reindex_item(conn: psycopg.Connection, item_id: str) -> int:
    """(Re)build the chunks for one knowledge item. Only Verified items are indexed for retrieval."""
    conn.execute("DELETE FROM embeddings WHERE knowledge_item_id = %s", (item_id,))
    item = conn.execute(
        "SELECT id, organization_id, title, area, description, steps, exceptions, contacts, status FROM knowledge_items WHERE id = %s",
        (item_id,),
    ).fetchone()
    if not item or item["status"] != "Verified":
        return 0
    parts = chunks_for(item)
    for text, vec in zip(parts, embed(parts)):
        conn.execute(
            "INSERT INTO embeddings (organization_id, knowledge_item_id, chunk, embedding, model) VALUES (%s, %s, %s, %s::vector, %s)",
            (item["organization_id"], item["id"], text, _literal(vec), MODEL),
        )
    return len(parts)


def reindex_org(conn: psycopg.Connection, org_id: str) -> None:
    for row in conn.execute("SELECT id FROM knowledge_items WHERE organization_id = %s", (org_id,)).fetchall():
        reindex_item(conn, row["id"])


def semantic_scores(conn: psycopg.Connection, user: User, question: str, limit: int = 20) -> dict[str, float]:
    """Best cosine similarity per knowledge item, searched ONLY within items the user may see (authorization before retrieval)."""
    where, params = visibility_sql(user, "k")
    vec = _literal(embed([question])[0])
    rows = conn.execute(
        f"""
        SELECT e.knowledge_item_id AS id, MAX(1 - (e.embedding <=> %s::vector)) AS sim
        FROM embeddings e JOIN knowledge_items k ON k.id = e.knowledge_item_id
        WHERE {where} AND e.organization_id = k.organization_id AND k.status = 'Verified'
        GROUP BY e.knowledge_item_id
        ORDER BY sim DESC
        LIMIT %s
        """,
        (vec, *params, limit),
    ).fetchall()
    return {r["id"]: float(r["sim"]) for r in rows}
