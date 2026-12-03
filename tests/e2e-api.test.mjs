// End-to-end API tests. Run against a running server:
//   npm run dev   (or npm start)   then   npm test
// BASE_URL defaults to http://localhost:3000. The suite resets demo data first.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';

const PASSWORD = 'BrainBridge@2026';
const sessions = new Map();
const emailOf = (id) => `${id.slice(2)}@${['u-gwen', 'u-omar'].includes(id) ? 'globex' : 'acme'}.test`;
async function cookieFor(user) {
  if (user === null) return '';
  if (user.startsWith('bb_session=')) return user;
  if (!sessions.has(user)) {
    const res = await fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: emailOf(user), password: PASSWORD }),
    });
    assert.equal(res.status, 200, `login ${user}`);
    sessions.set(user, res.headers.get('set-cookie').split(';')[0]);
  }
  return sessions.get(user);
}

async function call(user, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { cookie: await cookieFor(user), ...(body ? { 'content-type': 'application/json' } : {}) },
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

test('authentication: sign-in required, wrong password rejected', async () => {
  assert.equal((await get(null, '/api/knowledge')).status, 401);
  assert.equal((await get('bb_session=u-priya.9999999999999.forged', '/api/knowledge')).status, 401);
  const bad = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'priya@acme.test', password: 'wrong-password' }) });
  assert.equal(bad.status, 401);
  const me = (await get('u-priya', '/api/session')).data;
  assert.equal(me.user.email, 'priya@acme.test');
  assert.equal(me.demoUsers, undefined);
  const users = (await get('u-priya', '/api/users')).data;
  assert.ok(users.every((u) => u.passwordHash === undefined), 'password hashes never leave the server');
});

test('sign-up creates an isolated organization; admin can add teammates', async () => {
  const email = `owner-${Date.now()}@example.test`;
  const res = await fetch(BASE + '/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Test Owner', email, password: 'longenough1', organization: 'Initech Test' }) });
  assert.equal(res.status, 201);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const me = (await get(cookie, '/api/session')).data;
  assert.equal(me.user.role, 'Admin');
  assert.equal(me.org.name, 'Initech Test');
  assert.equal((await get(cookie, '/api/knowledge')).data.length, 0, 'new org starts empty');
  const dup = await fetch(BASE + '/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'X Y', email, password: 'longenough1', organization: 'Other' }) });
  assert.equal(dup.status, 409);
  const mate = await post(cookie, '/api/users', { name: 'Team Mate', email: `mate-${Date.now()}@example.test`, password: 'longenough2', role: 'Reviewer' });
  assert.equal(mate.status, 201);
  assert.equal((await get(cookie, '/api/users')).data.length, 2);
  assert.equal((await post('u-theo', '/api/users', { name: 'No Way', email: 'nope@example.test', password: 'longenough3' })).status, 403);
  // Reset of demo data keeps signed-up workspaces.
  assert.equal((await post(cookie, '/api/admin/reset')).status, 403);
  assert.equal((await post('u-priya', '/api/admin/reset')).status, 201);
  assert.equal((await get(cookie, '/api/session')).data.org.name, 'Initech Test');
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
    'The most common mistake is retrying duplicates. I learned the hard way to always check the ledger first and never reprocess twice.',
    'Another lesson: always tell the payments lead before reprocessing anything above ten thousand dollars, and never skip the ledger check.',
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
  const docx = await fetch(`${BASE}/api/handover/${i.id}/docx`, { headers: { cookie: await cookieFor('u-samira') } });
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

test('workspace settings: admin-only, validated, enforced', async () => {
  assert.equal((await patch('u-theo', '/api/org', { settings: { showCitations: false } })).status, 403);
  assert.equal((await patch('u-priya', '/api/org', { settings: { reviewIntervalDays: 7 } })).status, 422);
  const r = await patch('u-priya', '/api/org', { settings: { showCitations: false, reviewIntervalDays: 30, requireReviewNote: true } });
  assert.equal(r.status, 200);
  assert.equal(r.data.settings.showCitations, false);
  assert.equal((await get('u-theo', '/api/session')).data.settings.reviewIntervalDays, 30);
  const rag = (await post('u-samira', '/api/assistant/ask', { question: 'How does payment reconciliation work?' })).data;
  assert.equal(rag.citations.length, 0);
  assert.doesNotMatch(rag.answer, /\[1\]/);
  // Review note required when rejecting.
  assert.equal((await patch('u-marcus', '/api/knowledge/k-5', { decision: 'reject' })).status, 422);
  assert.equal((await patch('u-gwen', '/api/org', { name: 'Hijack' })).data.org.name, 'Hijack', 'Gwen renames only her own org');
  assert.equal((await get('u-priya', '/api/org')).data.org.name, 'Acme Payments');
  await patch('u-gwen', '/api/org', { name: 'Globex Logistics' });
  await patch('u-priya', '/api/org', { settings: { showCitations: true, reviewIntervalDays: 90, requireReviewNote: false } });
});

test('documents: preview, link, unlink, delete, tenant scoped', async () => {
  const up = (await post('u-maya', '/api/documents', { name: 'recon-notes.txt', text: 'Reconciliation notes for month end settlements.', knowledgeId: 'k-1' })).data;
  assert.equal(up.linkedItems, 1);
  const detail = (await get('u-maya', `/api/documents/${up.id}`)).data;
  assert.match(detail.text, /month end/);
  assert.equal((await get('u-gwen', `/api/documents/${up.id}`)).status, 404);
  assert.equal((await patch('u-gwen', `/api/documents/${up.id}`, { unlink: 'k-1' })).status, 404);
  assert.equal((await patch('u-maya', `/api/documents/${up.id}`, { link: 'k-g1' })).status, 404, 'cannot link another tenant item');
  const k1 = (await get('u-maya', '/api/knowledge/k-1')).data;
  assert.ok(k1.documents.some((d) => d.id === up.id));
  assert.equal((await patch('u-maya', `/api/documents/${up.id}`, { unlink: 'k-1' })).data.linkedItems, 0);
  assert.equal((await call('u-theo', 'DELETE', `/api/documents/${up.id}`)).status, 403, 'employee cannot delete others\' uploads');
  assert.equal((await call('u-maya', 'DELETE', `/api/documents/${up.id}`)).status, 200);
  assert.equal((await get('u-maya', `/api/documents/${up.id}`)).status, 404);
});

test('knowledge lifecycle: submit, archive, restore, outdated', async () => {
  assert.equal((await patch('u-ari', '/api/knowledge/k-5', { decision: 'submit' })).data.status, 'Review');
  assert.equal((await patch('u-theo', '/api/knowledge/k-1', { decision: 'archive' })).status, 403);
  assert.equal((await patch('u-marcus', '/api/knowledge/k-3', { decision: 'mark_outdated' })).data.status, 'Outdated');
  assert.equal((await patch('u-marcus', '/api/knowledge/k-3', { decision: 'archive' })).data.status, 'Archived');
  assert.ok(!(await get('u-priya', '/api/knowledge')).data.some((k) => k.id === 'k-3'), 'archived hidden by default');
  assert.ok((await get('u-priya', '/api/knowledge?status=Archived')).data.some((k) => k.id === 'k-3'));
  assert.equal((await patch('u-marcus', '/api/knowledge/k-3', { decision: 'restore' })).data.status, 'Draft');
});

test('people: remove teammate, last-admin guard, onboarding checklist', async () => {
  const sum = (await get('u-priya', '/api/dashboard/summary')).data;
  assert.equal(sum.onboarding.total, 7);
  assert.ok(sum.onboarding.steps.find((s) => s.key === 'reviewer').done);
  assert.equal((await patch('u-priya', '/api/users/u-priya', { role: 'Employee' })).status, 422, 'last admin cannot demote self');
  assert.equal((await call('u-priya', 'DELETE', '/api/users/u-priya')).status, 422);
  assert.equal((await call('u-theo', 'DELETE', '/api/users/u-ari')).status, 403);
  assert.equal((await call('u-gwen', 'DELETE', '/api/users/u-ari')).status, 404);
  assert.equal((await call('u-priya', 'DELETE', '/api/users/u-helen')).status, 200);
  assert.ok(!(await get('u-priya', '/api/users')).data.some((u) => u.id === 'u-helen'));
  await post('u-priya', '/api/admin/reset');
});
