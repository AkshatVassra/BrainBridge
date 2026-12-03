/**
 * Document text extraction for TXT/MD, DOCX and (simple) PDF using only
 * Node built-ins. Output is plain text used for indexing and retrieval.
 */
import zlib from 'node:zlib';

function unzipEntry(buf: Buffer, wanted: string): Buffer | null {
  // Locate the End Of Central Directory record.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (name === wanted) {
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + lNameLen + lExtraLen;
      const data = buf.subarray(start, start + compSize);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function docxText(buf: Buffer) {
  const xml = unzipEntry(buf, 'word/document.xml')?.toString('utf8');
  if (!xml) return '';
  return xml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function pdfText(buf: Buffer) {
  const raw = buf.toString('latin1');
  const out: string[] = [];
  const re = /<<([^]*?)>>\s*stream\r?\n([^]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    let content = m[2];
    if (/FlateDecode/.test(m[1])) {
      try {
        content = zlib.inflateSync(Buffer.from(m[2], 'latin1')).toString('latin1');
      } catch {
        continue;
      }
    }
    const strings = content.match(/\((?:\\.|[^\\)])*\)\s*T[jJ']|\[(?:[^\]])*\]\s*TJ/g);
    if (!strings) continue;
    for (const s of strings) {
      const parts = s.match(/\((?:\\.|[^\\)])*\)/g) ?? [];
      out.push(parts.map((x) => x.slice(1, -1).replace(/\\([()\\])/g, '$1').replace(/\\n/g, '\n')).join(''));
    }
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

export function extractText(name: string, base64: string): string {
  const buf = Buffer.from(base64, 'base64');
  const ext = name.split('.').pop()?.toLowerCase();
  try {
    if (ext === 'txt' || ext === 'md') return buf.toString('utf8');
    if (ext === 'docx') return docxText(buf);
    if (ext === 'pdf') return pdfText(buf);
  } catch {
    return '';
  }
  return '';
}
