// End-to-end API tests. Run against a running server:
//   npm run dev   (or npm start)   then   npm test
// BASE_URL defaults to http://localhost:3000. The suite resets demo data first.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';

async function call(user, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { cookie: `bb_user=${user}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const get = (u, p) => call(u, 'GET', p);
const post = (u, p, b = {}) => call(u, 'POST', p, b);
const patch = (u, p, b) => call(u, 'PATCH', p, b);

test('reset demo data (admin only)', async () => {
  assert.equal((await post('u-theo', '/api/admin/reset')).status, 403);
  assert.equal((await post('u-priya', '/api/admin/reset')).status, 201);
});

test('tenant isolation: Acme and Globex never see each other', async () => {
  const acme = (await get('u-priya', '/api/knowledge')).data;
  const globex = (await get('u-gwen', '/api/knowledge')).data;
  assert.ok(acme.length > 3);
  assert.ok(!acme.some((k) => k.id === 'k-g1'));
  assert.deepEqual(globex.map((k) => k.id), ['k-g1']);
  assert.equal((await get('u-gwen', '/api/knowledge/k-1')).status, 404);
  assert.equal((await patch('u-gwen', '/api/knowledge/k-2', { decision: 'approve' })).status, 404);
  assert.ok(!(await get('u-gwen', '/api/transfers')).data.length);
  const rag = (await post('u-gwen', '/api/assistant/ask', { question: 'payment reconciliation settlement ledger' })).data;
  assert.equal(rag.citations.length, 0, 'Globex must not retrieve Acme knowledge');
});

test('RBAC: restricted items hidden from employees, reviewers cannot self-approve', async () => {
  const theoItems = (await get('u-theo', '/api/knowledge')).data.map((k) => k.id);
  assert.ok(!theoItems.includes('k-9'), 'restricted item hidden from Employee');
  assert.ok((await get('u-marcus', '/api/knowledge')).data.some((k) => k.id === 'k-9'));
  assert.equal((await patch('u-theo', '/api/knowledge/k-2', { decision: 'approve' })).status, 403);
  assert.equal((await post('u-theo', '/api/transfers', { successorId: 'u-samira', area: 'Payments platform' })).status, 403);
});

test('interview → extraction → review → verified → RAG answer with citation', async () => {
  let i = (await post('u-theo', '/api/interviews', { area: 'Payments platform', topic: 'Refund batch reprocessing' })).data;
  assert.equal(i.status, 'In Progress');
  const answers = [
    'This starts when the nightly refund batch alert fires because refunds stuck in pending block the merchant payout cycle.',
    'First I open the refund console and export the pending list. Then I run the reprocess script for each batch id. Finally I confirm the ledger totals match.',
    'If the processor returns a duplicate error, do not retry; instead mark the refund as settled manually. Unless the amount exceeds $10k, then escalate.',
    'I ping the payments lead on Slack and email the processor account manager with the batch id and error codes.',
    'I use the refund console, the reprocess script in the ops repo, and the ledger dashboard in the finance database.',
    'A successor is ready when they can run a reprocess drill on their own and demonstrate the duplicate-error workaround without me.',
  ];
  for (const a of answers) {
    if (i.status !== 'In Progress' || !i.currentQuestion) break;
    i = (await post('u-theo', `/api/interviews/${i.id}/answer`, { answer: a })).data;
  }
  assert.equal(i.currentQuestion, null, 'no pending question once all topics are covered');
  assert.equal((await post('u-theo', `/api/interviews/${i.id}/answer`, { answer: 'extra' })).status, 409);
  // Persistence/resume: the interview is listed and retrievable.
  assert.ok((await get('u-theo', `/api/interviews/${i.id}`)).data.messages.length >= 2);
  assert.equal((await get('u-samira', `/api/interviews/${i.id}`)).status, 404, 'other employees cannot read it');

  const done = (await post('u-theo', `/api/interviews/${i.id}/complete`)).data;
  const k = done.knowledge;
  assert.equal(k.status, 'Review');
  assert.ok(k.steps.length >= 2, 'steps extracted');
  assert.ok(k.exceptions.length >= 1, 'exceptions extracted');
  assert.ok(k.coverage >= 50);

  // Not retrievable before verification.
  let rag = (await post('u-samira', '/api/assistant/ask', { question: 'How do I reprocess a refund batch?' })).data;
  assert.ok(!rag.citations.some((c) => c.id === k.id));

  assert.equal((await patch('u-theo', `/api/knowledge/${k.id}`, { decision: 'approve' })).status, 403, 'owner cannot self-verify');
  const approved = (await patch('u-marcus', `/api/knowledge/${k.id}`, { decision: 'approve' })).data;
  assert.equal(approved.status, 'Verified');

  rag = (await post('u-samira', '/api/assistant/ask', { question: 'How do I reprocess a refund batch?' })).data;
  assert.equal(rag.citations[0].id, k.id);
  assert.match(rag.answer, /\[1\]/);
  // Handover document: JSON, Word export, tenant isolation.
  const h = (await get('u-samira', `/api/handover/${i.id}`)).data;
  assert.equal(h.status, 'Verified');
  assert.ok(h.steps.length >= 2 && h.readiness.length >= 3 && h.transcript.length >= 3);
  const docx = await fetch(`${BASE}/api/handover/${i.id}/docx`, { headers: { cookie: 'bb_user=u-samira' } });
  assert.equal(docx.status, 200);
  assert.match(docx.headers.get('content-type'), /wordprocessingml/);
  const bytes = Buffer.from(await docx.arrayBuffer());
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  assert.equal((await get('u-gwen', `/api/handover/${i.id}`)).status, 404);
});

test('assistant refuses without evidence', async () => {
  const rag = (await post('u-priya', '/api/assistant/ask', { question: 'What is the office wifi password?' })).data;
  assert.equal(rag.confidence, 'Insufficient evidence');
  assert.equal(rag.citations.length, 0);
});

test('risk is explainable and drops after a verified transfer', async () => {
  const before = (await get('u-dana', '/api/risks')).data.find((r) => r.area === 'Payments platform');
  assert.ok(before.reasons.length > 0);
  assert.ok(['Critical', 'High'].includes(before.level));

  const plan = (await post('u-dana', '/api/transfers', { area: 'Payments platform', successorId: 'u-samira', title: 'Payments backup' })).data;
  assert.ok(plan.tasks.length >= 3);
  assert.equal((await post('u-marcus', `/api/transfers/${plan.id}/verify`, { note: 'early' })).status, 409);
  for (const t of plan.tasks) {
    const r = await patch('u-samira', `/api/transfers/${plan.id}/tasks/${t.id}`, { status: 'Completed' });
    assert.equal(r.status, 200);
  }
  assert.equal((await post('u-samira', `/api/transfers/${plan.id}/verify`, { note: 'x' })).status, 403, 'successor cannot self-verify');
  const verified = (await post('u-marcus', `/api/transfers/${plan.id}/verify`, { note: 'Ran a recovery drill unaided' })).data;
  assert.equal(verified.status, 'Verified');

  const after = (await get('u-dana', '/api/risks')).data.find((r) => r.area === 'Payments platform');
  assert.ok(after.score < before.score, `risk should drop (${before.score} → ${after.score})`);
  assert.ok(after.experts.includes('Samira Okafor'));
});

test('document ingestion extracts text and is tenant scoped', async () => {
  const text = 'Vendor onboarding checklist: collect tax forms then create the vendor in the ERP.';
  const d = (await post('u-maya', '/api/documents', { name: 'vendor.txt', base64: Buffer.from(text).toString('base64'), sizeBytes: text.length })).data;
  assert.equal(d.status, 'Indexed');
  assert.equal((await post('u-maya', '/api/documents', { name: 'evil.exe', text: 'x' })).status, 422);
  assert.ok(!(await get('u-gwen', '/api/documents')).data.some((x) => x.name === 'vendor.txt'));
});
