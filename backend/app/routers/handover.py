"""Knowledge Transfer (handover) document: port of src/lib/handover.ts (JSON + .docx export)."""
from __future__ import annotations

import io
import math
import re
import zipfile

import psycopg
from fastapi import APIRouter, Depends
from fastapi.responses import Response

from ..common import DAY, HttpError, User, current_user, fmt_date, now
from ..db import all_, one, tx

router = APIRouter(prefix="/api")


def _round(x: float) -> int:
    return int(math.floor(x + 0.5))


def _sentences(s: str) -> list[str]:
    parts = (x.strip() for x in re.split(r"(?<=[.!?])\s+", s))
    return [x for x in parts if len(re.split(r"\s+", x)) >= 3]


def _area_risk(conn: psycopg.Connection, user: User, area: str) -> dict | None:
    """Single source of truth: the risk engine in routers/risk.py."""
    from .risk import compute_risks

    r = next((x for x in compute_risks(conn, user) if x["area"] == area), None)
    return {"level": r["level"], "score": r["score"], "reasons": r["reasons"]} if r else None


def build_handover(conn: psycopg.Connection, user: User, interview_id: str) -> dict:
    i = one(conn, "SELECT * FROM interviews WHERE id = %s AND organization_id = %s", (interview_id, user.org_id))
    if not i:
        raise HttpError(404, "Interview not found")
    if i["status"] != "Completed" or not i["knowledge_id"]:
        raise HttpError(409, "Finish the interview to generate its handover document.")
    k = one(conn, "SELECT * FROM knowledge_items WHERE id = %s AND organization_id = %s", (i["knowledge_id"], user.org_id))
    if not k:
        raise HttpError(404, "Knowledge item not found")
    expert = one(conn, "SELECT name, team, role FROM users WHERE id = %s", (i["user_id"],)) or {"name": None, "team": None, "role": None}

    def name(uid):
        if not uid:
            return None
        r = one(conn, "SELECT name FROM users WHERE id = %s", (uid,))
        return r["name"] if r else None

    k_steps = list(k["steps"] or [])
    k_exc = list(k["exceptions"] or [])
    tools = [s.replace("Tooling: ", "", 1) for s in k_steps if s.startswith("Tooling: ")]
    steps = [s for s in k_steps if not s.startswith("Tooling: ")]

    msgs = all_(conn, "SELECT role, slot, text FROM interview_messages WHERE interview_id = %s ORDER BY seq", (i["id"],))
    readiness_answers = " ".join(m["text"] for m in msgs if m["role"] == "user" and m["slot"] == "readiness")
    readiness = [
        *_sentences(readiness_answers),
        "Successor can explain the purpose and the trigger without notes.",
        *(["Successor performs the full procedure once under supervision."] if steps else []),
        *(["Successor handles at least one exception path correctly."] if k_exc else []),
        "A reviewer verifies readiness in BrainBridge with written evidence.",
    ]
    transcript = [
        {"question": m["text"], "answer": msgs[n + 1]["text"]}
        for n, m in enumerate(msgs)
        if m["role"] == "assistant" and n + 1 < len(msgs) and msgs[n + 1]["role"] == "user"
    ]

    t = one(
        conn,
        "SELECT * FROM transfer_plans WHERE organization_id = %s AND area = %s ORDER BY created_at DESC LIMIT 1",
        (user.org_id, k["area"]),
    )
    transfer = None
    if t:
        tasks = all_(conn, "SELECT status FROM transfer_tasks WHERE transfer_plan_id = %s", (t["id"],))
        done = sum(1 for x in tasks if x["status"] == "Completed")
        transfer = {
            "title": t["title"],
            "successor": name(t["successor_id"]) or "Unassigned",
            "status": t["status"],
            "progress": _round(done / len(tasks) * 100) if tasks else 0,
            "due": fmt_date(t["due"]),
        }

    return {
        "id": i["id"],
        "title": k["title"],
        "area": k["area"],
        "type": k["type"],
        "expert": {"name": expert["name"], "team": expert["team"], "role": expert["role"]},
        "generatedAt": fmt_date(now()),
        "status": k["status"],
        "verifiedBy": name(k["verified_by"]),
        "verifiedAt": fmt_date(k["verified_at"]),
        "coverage": k["coverage"],
        "provider": i["provider"],
        "mode": i["mode"],
        "knowledgeId": k["id"],
        "summary": k["description"],
        "steps": steps,
        "exceptions": k_exc,
        "contacts": list(k["contacts"] or []),
        "tools": tools,
        "readiness": readiness,
        "gaps": list(k["gaps"] or []),
        "transfer": transfer,
        "risk": _area_risk(conn, user, k["area"]),
        "transcript": transcript,
    }


# ------------------------------------------------------------------ DOCX


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _para(text: str, style: str | None = None, bold: bool = False, color: str | None = None, size: int | None = None) -> str:
    rpr = ("<w:b/>" if bold else "") + (f'<w:color w:val="{color}"/>' if color else "") + (f'<w:sz w:val="{size}"/>' if size else "")
    ppr = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""
    return f'<w:p>{ppr}<w:r>{f"<w:rPr>{rpr}</w:rPr>" if rpr else ""}<w:t xml:space="preserve">{_esc(text)}</w:t></w:r></w:p>'


def _list(items: list[str], numbered: bool = False, empty: str = "None recorded.") -> str:
    if not items:
        return _para(empty, "Muted")
    return "".join(_para(f"{f'{n + 1}.' if numbered else '•'}  {x}", "ListPara") for n, x in enumerate(items))


def handover_docx(h: dict) -> bytes:
    verified = f" — verified by {h['verifiedBy']} on {h['verifiedAt']}" if h["verifiedBy"] else " — awaiting reviewer verification"
    risk, tr = h["risk"], h["transfer"]
    body = "".join([
        _para("KNOWLEDGE TRANSFER DOCUMENT", "Eyebrow"),
        _para(h["title"], "Title"),
        _para(f"{h['area']} · {h['type']} · Expert: {h['expert']['name']} ({h['expert']['team']})", "Muted"),
        _para(f"Status: {h['status']}{verified} · Coverage {h['coverage']}% · Generated {h['generatedAt']}", "Muted"),
        _para("1. Overview", "Heading1"),
        _para(h["summary"]),
        _para("2. Step-by-step procedure", "Heading1"),
        _list(h["steps"], True),
        _para("3. Exceptions and edge cases", "Heading1"),
        _list(h["exceptions"]),
        _para("4. People and escalation", "Heading1"),
        _list(h["contacts"]),
        _para("5. Systems and tools", "Heading1"),
        _list(h["tools"]),
        _para("6. Successor readiness checklist", "Heading1"),
        _list([f"☐ {x}" for x in h["readiness"]]),
        _para("7. Open knowledge gaps", "Heading1"),
        _list(h["gaps"], False, "No gaps detected."),
        _para("8. Continuity context", "Heading1"),
        _para(f"Area risk: {risk['level']} ({risk['score']}/100). {' '.join(risk['reasons'])}") if risk else "",
        _para(f'Transfer plan "{tr["title"]}": successor {tr["successor"]}, {tr["status"]}, {tr["progress"]}% complete, due {tr["due"]}.')
        if tr else _para("No transfer plan exists yet for this area.", "Muted"),
        _para("Appendix: Interview transcript", "Heading1"),
        *[_para(f"Q{n + 1}. {t['question']}", None, bold=True) + _para(t["answer"]) for n, t in enumerate(h["transcript"])],
        _para(f"Captured by {h['provider']} in {h['mode']} mode. Generated by BrainBridge.", "Muted"),
    ])

    document = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>'

    def style(sid: str, ppr: str, rpr: str) -> str:
        return f'<w:style w:type="paragraph" w:styleId="{sid}"><w:name w:val="{sid}"/><w:basedOn w:val="Normal"/><w:pPr>{ppr}</w:pPr><w:rPr>{rpr}</w:rPr></w:style>'

    styles = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:color w:val="1F2933"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
        + style("Title", '<w:spacing w:after="80"/>', '<w:b/><w:sz w:val="44"/><w:color w:val="0F3D3E"/>')
        + style("Heading1", '<w:keepNext/><w:spacing w:before="320" w:after="100"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="CBD5D1"/></w:pBdr>', '<w:b/><w:sz w:val="28"/><w:color w:val="0F766E"/>')
        + style("Eyebrow", '<w:spacing w:after="60"/>', '<w:b/><w:sz w:val="16"/><w:color w:val="0F766E"/><w:spacing w:val="20"/>')
        + style("Muted", "", '<w:sz w:val="19"/><w:color w:val="6B7280"/>')
        + style("ListPara", '<w:ind w:left="360" w:hanging="240"/><w:spacing w:after="60"/>', "")
        + "</w:styles>"
    )
    files = [
        ("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'),
        ("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
        ("word/_rels/document.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
        ("word/document.xml", document),
        ("word/styles.xml", styles),
    ]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for fname, content in files:
            z.writestr(fname, content.encode("utf8"))
    return buf.getvalue()


@router.get("/handover/{interview_id}")
def get_handover(interview_id: str, user: User = Depends(current_user)):
    with tx() as conn:
        return build_handover(conn, user, interview_id)


@router.get("/handover/{interview_id}/docx")
def get_handover_docx(interview_id: str, user: User = Depends(current_user)):
    with tx() as conn:
        h = build_handover(conn, user, interview_id)
    name = re.sub(r"[^\w\- ]+", "", f"Handover - {h['title']}", flags=re.ASCII)[:80]
    return Response(
        content=handover_docx(h),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{name}.docx"'},
    )
