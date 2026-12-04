"""RAG assistant: port of ask() in src/lib/services.ts, made hybrid (lexical + pgvector), permission-aware."""
from __future__ import annotations

import re

from fastapi import APIRouter, Body, Depends

from .. import embeddings
from ..common import HttpError, User, audit, current_user, fmt_date, name_of, org_settings, visibility_sql
from ..db import all_, tx

router = APIRouter(prefix="/api")

PROVIDER = "bb-hybrid v2 (lexical + pgvector, permission-aware)"
SEMANTIC_MIN = 0.55
REFUSAL = (
    "I could not find verified knowledge that answers this. I only answer from approved organizational memory, "
    "so I will not guess. Consider capturing this through an interview or asking the likely owner."
)


@router.post("/assistant/ask")
def ask(body: dict = Body(default={}), user: User = Depends(current_user)):
    question = body.get("question")
    q = ("" if question is None else str(question)).strip()
    if not q:
        raise HttpError(422, "Ask a question.")
    tokens = embeddings.tokens
    terms = list(dict.fromkeys(tokens(q)))
    need = min(2, len(terms))

    with tx() as conn:
        # Authorization happens BEFORE retrieval: only tenant-visible, verified items are candidates.
        where, params = visibility_sql(user, "k")
        candidates = all_(
            conn,
            f"SELECT k.* FROM knowledge_items k WHERE {where} AND k.status = 'Verified' ORDER BY k.created_at",
            params,
        )
        docs = all_(
            conn,
            """SELECT d.id, d.name, d.text,
                      COALESCE(ARRAY(SELECT l.knowledge_item_id FROM document_links l WHERE l.document_id = d.id), '{}') AS linked
               FROM documents d WHERE d.organization_id = %s AND d.status = 'Indexed' ORDER BY d.updated_at DESC""",
            (user.org_id,),
        )
        semantic = embeddings.semantic_scores(conn, user, q) if terms else {}

        scored = []
        for k in candidates:
            title, area = tokens(k["title"]), tokens(k["area"])
            body_toks = tokens(" ".join([k["description"], *(k["steps"] or []), *(k["exceptions"] or []), *(k["contacts"] or [])]))
            score = 0
            matched: list[str] = []
            for t in terms:
                hit = title.count(t) * 3 + area.count(t) * 2 + body_toks.count(t)
                if hit:
                    matched.append(t)
                score += hit
            lexical = score * (len(matched) / max(1, len(terms)))
            cos = semantic.get(k["id"], 0.0)
            lexical_pass = len(matched) >= need and lexical >= 1.5
            semantic_pass = bool(terms) and cos >= SEMANTIC_MIN and len(matched) >= need
            if lexical_pass or semantic_pass:
                scored.append({"k": k, "score": lexical * (1 + cos), "matched": matched})
        scored.sort(key=lambda r: -r["score"])
        scored = scored[:3]

        audit(conn, user.org_id, user.id, "Assistant query", f"{user.name} asked: {q[:80]}", "info")
        retrieval = {"model": embeddings.MODEL, "semantic": {kid: round(v, 4) for kid, v in semantic.items()}}

        if not scored:
            return {
                "answer": REFUSAL,
                "confidence": "Insufficient evidence",
                "sources": [],
                "citations": [],
                "provider": PROVIDER,
                "retrieval": retrieval,
            }

        top = scored[0]["k"]
        parts = [f"{top['description']}"]
        if top["steps"]:
            parts.append("Steps: " + " ".join(f"({n + 1}) {s}" for n, s in enumerate(top["steps"])) + " [1]")
        if top["exceptions"]:
            parts.append(f"Exceptions: {'; '.join(top['exceptions'])} [1]")
        if top["contacts"]:
            parts.append(f"Contacts: {', '.join(top['contacts'])}.")
        for n, r in enumerate(scored[1:]):
            parts.append(f"Related: {r['k']['title']} — {r['k']['description']} [{n + 2}]")
        parts.append(f"Owner: {name_of(conn, top['owner_id'])}. Last verified {fmt_date(top['verified_at'])}.")

        top_ids = {r["k"]["id"] for r in scored}
        linked = [d for d in docs if any(i in top_ids for i in (d["linked"] or []))]
        linked_ids = {d["id"] for d in linked}
        matched_docs = [d for d in docs if d["id"] not in linked_ids and any(t in terms for t in tokens(d["text"] + " " + d["name"]))]
        related_docs = (linked + matched_docs)[:3]
        show = bool(org_settings(conn, user.org_id).get("showCitations"))
        ratio = len(scored[0]["matched"]) / max(1, len(terms))
        answer = "\n\n".join(parts)

        return {
            "answer": answer if show else re.sub(r" \[\d+\]", "", answer),
            "confidence": "High confidence" if ratio >= 0.6 else "Partial evidence",
            "sources": [r["k"]["title"] for r in scored] + [d["name"] for d in related_docs],
            "citationsHidden": not show,
            "citations": [
                {"n": n + 1, "id": r["k"]["id"], "title": r["k"]["title"], "owner": name_of(conn, r["k"]["owner_id"]), "verifiedAt": fmt_date(r["k"]["verified_at"])}
                for n, r in enumerate(scored if show else [])
            ],
            "provider": PROVIDER,
            "retrieval": retrieval,
        }
