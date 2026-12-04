"""Document text extraction for TXT/MD, DOCX and (simple) PDF using only the standard library.
Mirrors src/lib/ingest.ts."""
from __future__ import annotations

import base64 as _b64
import io
import re
import zipfile
import zlib


def _docx_text(buf: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(buf)) as z:
            xml = z.read("word/document.xml").decode("utf8", errors="replace")
    except Exception:
        return ""
    if not xml:
        return ""
    xml = xml.replace("</w:p>", "\n").replace("<w:tab/>", "\t")
    xml = re.sub(r"<[^>]+>", "", xml)
    xml = xml.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&apos;", "'")
    xml = re.sub(r"\n{3,}", "\n\n", xml)
    return xml.strip()


_STREAM = re.compile(r"<<(.*?)>>\s*stream\r?\n(.*?)\r?\nendstream", re.S)
_STRINGS = re.compile(r"\((?:\\.|[^\\)])*\)\s*T[jJ']|\[(?:[^\]])*\]\s*TJ", re.S)
_PART = re.compile(r"\((?:\\.|[^\\)])*\)", re.S)


def _pdf_text(buf: bytes) -> str:
    raw = buf.decode("latin1")
    out: list[str] = []
    for m in _STREAM.finditer(raw):
        content = m.group(2)
        if "FlateDecode" in m.group(1):
            try:
                content = zlib.decompress(content.encode("latin1")).decode("latin1")
            except Exception:
                continue
        for s in _STRINGS.findall(content):
            parts = _PART.findall(s)
            out.append("".join(re.sub(r"\\([()\\])", r"\1", x[1:-1]).replace("\\n", "\n") for x in parts))
    return re.sub(r"\s+", " ", " ".join(out)).strip()


def extract_text(name: str, base64: str) -> str:
    try:
        buf = _b64.b64decode(base64 + "=" * (-len(base64) % 4))
    except Exception:
        return ""
    ext = name.split(".")[-1].lower()
    try:
        if ext in ("txt", "md"):
            return buf.decode("utf8", errors="replace")
        if ext == "docx":
            return _docx_text(buf)
        if ext == "pdf":
            return _pdf_text(buf)
    except Exception:
        return ""
    return ""
