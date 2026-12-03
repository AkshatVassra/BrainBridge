/**
 * Knowledge Transfer (handover) document: assembled from an interview, the
 * knowledge item it produced (including reviewer edits), the area's risk and
 * any transfer plan. Exported as JSON for the page and as a .docx file.
 */
import zlib from 'node:zlib';
import { HttpError } from './auth';
import { db, type User } from './store';
import { computeRisks, fmtDate } from './services';

export interface Handover {
  id: string;
  title: string;
  area: string;
  type: string;
  expert: { name: string; team: string; role: string };
  generatedAt: string;
  status: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  coverage: number;
  provider: string;
  mode: string;
  knowledgeId: string | null;
  summary: string;
  steps: string[];
  exceptions: string[];
  contacts: string[];
  tools: string[];
  readiness: string[];
  gaps: string[];
  transfer: { title: string; successor: string; status: string; progress: number; due: string | null } | null;
  risk: { level: string; score: number; reasons: string[] } | null;
  transcript: { question: string; answer: string }[];
}

const sentences = (s: string) =>
  s.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 3);

export function buildHandover(user: User, interviewId: string): Handover {
  const store = db();
  const i = store.interviews.find((x) => x.id === interviewId && x.orgId === user.orgId);
  if (!i) throw new HttpError(404, 'Interview not found');
  if (i.status !== 'Completed' || !i.knowledgeId) throw new HttpError(409, 'Finish the interview to generate its handover document.');
  const k = store.knowledge.find((x) => x.id === i.knowledgeId && x.orgId === user.orgId);
  if (!k) throw new HttpError(404, 'Knowledge item not found');
  const expert = store.users.find((u) => u.id === i.userId)!;
  const name = (id?: string | null) => store.users.find((u) => u.id === id)?.name ?? null;

  const tools = k.steps.filter((s) => s.startsWith('Tooling: ')).map((s) => s.replace('Tooling: ', ''));
  const steps = k.steps.filter((s) => !s.startsWith('Tooling: '));

  const readinessAnswers = i.messages.filter((m) => m.role === 'user' && m.slot === 'readiness').map((m) => m.text).join(' ');
  const readiness = [
    ...sentences(readinessAnswers),
    'Successor can explain the purpose and the trigger without notes.',
    ...(steps.length ? ['Successor performs the full procedure once under supervision.'] : []),
    ...(k.exceptions.length ? ['Successor handles at least one exception path correctly.'] : []),
    'A reviewer verifies readiness in BrainBridge with written evidence.',
  ];

  const transcript: Handover['transcript'] = [];
  i.messages.forEach((m, n) => {
    if (m.role === 'assistant' && i.messages[n + 1]?.role === 'user') {
      transcript.push({ question: m.text, answer: i.messages[n + 1].text });
    }
  });

  const t = store.transfers
    .filter((x) => x.orgId === user.orgId && x.area === k.area)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const r = computeRisks(user).find((x) => x.area === k.area);

  return {
    id: i.id,
    title: k.title,
    area: k.area,
    type: k.type,
    expert: { name: expert.name, team: expert.team, role: expert.role },
    generatedAt: fmtDate(new Date().toISOString())!,
    status: k.status,
    verifiedBy: name(k.verifiedBy),
    verifiedAt: fmtDate(k.verifiedAt),
    coverage: k.coverage,
    provider: i.provider,
    mode: i.mode,
    knowledgeId: k.id,
    summary: k.description,
    steps,
    exceptions: k.exceptions,
    contacts: k.contacts,
    tools,
    readiness,
    gaps: k.gaps,
    transfer: t
      ? {
          title: t.title,
          successor: name(t.successorId) ?? 'Unassigned',
          status: t.status,
          progress: t.tasks.length ? Math.round((t.tasks.filter((x) => x.status === 'Completed').length / t.tasks.length) * 100) : 0,
          due: fmtDate(t.due),
        }
      : null,
    risk: r ? { level: r.level, score: r.score, reasons: r.reasons } : null,
    transcript,
  };
}

// ------------------------------------------------------------------ DOCX

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const para = (text: string, style?: string, opts: { bold?: boolean; color?: string; size?: number } = {}) => {
  const rpr = [opts.bold ? '<w:b/>' : '', opts.color ? `<w:color w:val="${opts.color}"/>` : '', opts.size ? `<w:sz w:val="${opts.size}"/>` : ''].join('');
  return `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
};
const list = (items: string[], numbered = false, empty = 'None recorded.') =>
  items.length ? items.map((x, n) => para(`${numbered ? `${n + 1}.` : '•'}  ${x}`, 'ListPara')).join('') : para(empty, 'Muted');

export function handoverDocx(h: Handover): Buffer {
  const body = [
    para('KNOWLEDGE TRANSFER DOCUMENT', 'Eyebrow'),
    para(h.title, 'Title'),
    para(`${h.area} · ${h.type} · Expert: ${h.expert.name} (${h.expert.team})`, 'Muted'),
    para(
      `Status: ${h.status}${h.verifiedBy ? ` — verified by ${h.verifiedBy} on ${h.verifiedAt}` : ' — awaiting reviewer verification'} · Coverage ${h.coverage}% · Generated ${h.generatedAt}`,
      'Muted'
    ),
    para('1. Overview', 'Heading1'),
    para(h.summary),
    para('2. Step-by-step procedure', 'Heading1'),
    list(h.steps, true),
    para('3. Exceptions and edge cases', 'Heading1'),
    list(h.exceptions),
    para('4. People and escalation', 'Heading1'),
    list(h.contacts),
    para('5. Systems and tools', 'Heading1'),
    list(h.tools),
    para('6. Successor readiness checklist', 'Heading1'),
    list(h.readiness.map((x) => `☐ ${x}`)),
    para('7. Open knowledge gaps', 'Heading1'),
    list(h.gaps, false, 'No gaps detected.'),
    para('8. Continuity context', 'Heading1'),
    h.risk ? para(`Area risk: ${h.risk.level} (${h.risk.score}/100). ${h.risk.reasons.join(' ')}`) : '',
    h.transfer
      ? para(`Transfer plan "${h.transfer.title}": successor ${h.transfer.successor}, ${h.transfer.status}, ${h.transfer.progress}% complete, due ${h.transfer.due}.`)
      : para('No transfer plan exists yet for this area.', 'Muted'),
    para('Appendix: Interview transcript', 'Heading1'),
    ...h.transcript.flatMap((t, n) => [para(`Q${n + 1}. ${t.question}`, undefined, { bold: true }), para(t.answer)]),
    para(`Captured by ${h.provider} in ${h.mode} mode. Generated by BrainBridge.`, 'Muted'),
  ].join('');

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const style = (id: string, ppr: string, rpr: string) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${id}"/><w:basedOn w:val="Normal"/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:color w:val="1F2933"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style('Title', '<w:spacing w:after="80"/>', '<w:b/><w:sz w:val="44"/><w:color w:val="0F3D3E"/>')}${style('Heading1', '<w:keepNext/><w:spacing w:before="320" w:after="100"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="CBD5D1"/></w:pBdr>', '<w:b/><w:sz w:val="28"/><w:color w:val="0F766E"/>')}${style('Eyebrow', '<w:spacing w:after="60"/>', '<w:b/><w:sz w:val="16"/><w:color w:val="0F766E"/><w:spacing w:val="20"/>')}${style('Muted', '', '<w:sz w:val="19"/><w:color w:val="6B7280"/>')}${style('ListPara', '<w:ind w:left="360" w:hanging="240"/><w:spacing w:after="60"/>', '')}</w:styles>`;

  return zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['word/document.xml', document],
    ['word/styles.xml', styles],
  ]);
}

// Minimal ZIP writer (deflate) using node:zlib.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: [string, string][]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, 'utf8');
    const comp = zlib.deflateRawSync(data);
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 10);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, comp);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0, 12);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}
