import type { KnowledgeRecord, StoreShape, User } from './store';
import { hashPassword } from './password';

/** Password for every seeded demo account (documented in DEMO.md). */
export const DEMO_PASSWORD = 'BrainBridge@2026';

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const ahead = (days: number) => new Date(Date.now() + days * DAY).toISOString();

export const ACME = 'org-acme';
export const GLOBEX = 'org-globex';

const users: User[] = [
  { id: 'u-priya', orgId: ACME, name: 'Priya Shah', email: 'priya@acme.test', role: 'Admin', team: 'Operations' },
  { id: 'u-dana', orgId: ACME, name: 'Dana Ruiz', email: 'dana@acme.test', role: 'Manager', team: 'Payments' },
  { id: 'u-marcus', orgId: ACME, name: 'Marcus Hill', email: 'marcus@acme.test', role: 'Reviewer', team: 'Payments' },
  { id: 'u-theo', orgId: ACME, name: 'Theo Brooks', email: 'theo@acme.test', role: 'Employee', team: 'Payments' },
  { id: 'u-samira', orgId: ACME, name: 'Samira Okafor', email: 'samira@acme.test', role: 'Successor', team: 'Payments' },
  { id: 'u-helen', orgId: ACME, name: 'Helen Park', email: 'helen@acme.test', role: 'HR', team: 'People' },
  { id: 'u-maya', orgId: ACME, name: 'Maya Chen', email: 'maya@acme.test', role: 'Employee', team: 'Finance' },
  { id: 'u-nina', orgId: ACME, name: 'Nina Patel', email: 'nina@acme.test', role: 'Employee', team: 'Platform' },
  { id: 'u-jordan', orgId: ACME, name: 'Jordan Lee', email: 'jordan@acme.test', role: 'Employee', team: 'Customer success' },
  { id: 'u-luis', orgId: ACME, name: 'Luis Garcia', email: 'luis@acme.test', role: 'Successor', team: 'Customer success' },
  { id: 'u-ari', orgId: ACME, name: 'Ari Williams', email: 'ari@acme.test', role: 'Employee', team: 'Engineering' },
  { id: 'u-gwen', orgId: GLOBEX, name: 'Gwen Ito', email: 'gwen@globex.test', role: 'Admin', team: 'Operations' },
  { id: 'u-omar', orgId: GLOBEX, name: 'Omar Haddad', email: 'omar@globex.test', role: 'Employee', team: 'Logistics' },
];

function k(
  partial: Partial<KnowledgeRecord> &
    Pick<KnowledgeRecord, 'id' | 'orgId' | 'title' | 'type' | 'area' | 'ownerId' | 'status' | 'description'>,
  updatedDaysAgo: number
): KnowledgeRecord {
  const verified = partial.status === 'Verified' || partial.status === 'Outdated';
  const base: KnowledgeRecord = {
    confidentiality: 'Internal',
    coverage: 70,
    steps: [],
    exceptions: [],
    contacts: [],
    gaps: [],
    source: 'Manual entry',
    createdAt: ago(updatedDaysAgo + 30),
    updatedAt: ago(updatedDaysAgo),
    reviewDate: ahead(verified ? 60 - updatedDaysAgo : 14),
    verifiedAt: verified ? ago(updatedDaysAgo) : null,
    verifiedBy: verified ? 'u-marcus' : null,
    versions: [],
    ...partial,
  };
  base.versions = [
    {
      version: 1,
      description: base.description,
      steps: base.steps,
      exceptions: base.exceptions,
      contacts: base.contacts,
      editedBy: base.ownerId,
      at: base.createdAt,
    },
  ];
  return base;
}

export function buildSeed(): StoreShape {
  const knowledge: KnowledgeRecord[] = [
    k({
      id: 'k-1', orgId: ACME, title: 'Payment reconciliation workflow', type: 'Workflow', area: 'Finance operations',
      ownerId: 'u-maya', status: 'Verified', coverage: 92, source: 'Payments handbook v3',
      description: 'Month-end flow for matching processor settlements to the ledger, including exception handling for delayed payouts and multi-currency batches.',
      steps: ['Export processor settlement files on the 1st business day', 'Run the ledger match job and review the unmatched report', 'Route delayed payouts older than 3 days to the Payments Operations queue', 'Convert multi-currency batches at the settlement-date rate before matching'],
      exceptions: ['Delayed payouts: hold and re-run the match after 48 hours', 'Multi-currency batches: use the settlement-date FX rate, not the booking rate'],
      contacts: ['Payments Operations queue', 'Finance controller'],
    }, 2),
    k({
      id: 'k-2', orgId: ACME, title: 'Gateway timeout recovery', type: 'Troubleshooting', area: 'Payments platform',
      ownerId: 'u-theo', status: 'Review', coverage: 71, source: 'Interview with Theo Brooks',
      description: 'Symptoms, triage steps and escalation paths for intermittent gateway timeouts across regional payment processors.',
      steps: ['Check the regional processor status dashboard', 'Compare p95 latency per region', 'Fail traffic over to the secondary processor if p95 exceeds 4s for 5 minutes'],
      exceptions: ['EU region: failover needs compliance sign-off'],
      contacts: ['On-call payments engineer'],
      gaps: ['Rollback criteria after failover are not described'],
    }, 0.2),
    k({
      id: 'k-3', orgId: ACME, title: 'Queue selection decision record', type: 'Decision', area: 'Platform architecture',
      ownerId: 'u-nina', status: 'Verified', coverage: 88, source: 'Architecture decision log',
      description: 'Why the platform chose a managed queue for event fanout, with constraints, trade-offs and the conditions that would trigger a re-evaluation.',
      steps: ['Managed queue chosen for at-least-once delivery and zero ops overhead', 'Re-evaluate if sustained throughput exceeds 20k msgs/s'],
    }, 8),
    k({
      id: 'k-4', orgId: ACME, title: 'Enterprise renewal exceptions', type: 'Exception', area: 'Customer success',
      ownerId: 'u-jordan', status: 'Outdated', coverage: 49, source: 'CS playbook',
      description: 'Special handling for contract renewals with non-standard ramp schedules, credits and procurement requirements.',
      exceptions: ['Ramp schedules: renew at the final-year price', 'Procurement portals: submit 30 days before renewal'],
    }, 120),
    k({
      id: 'k-5', orgId: ACME, title: 'Incident review facilitation', type: 'SOP', area: 'Engineering enablement',
      ownerId: 'u-ari', status: 'Draft', coverage: 64, source: 'Interview with Ari Williams',
      description: 'Facilitation guide for blameless incident reviews, from timeline reconstruction through action ownership and follow-up.',
      gaps: ['No guidance for multi-team incidents', 'Follow-up tracking owner is not named'],
    }, 1),
    k({
      id: 'k-6', orgId: ACME, title: 'Settlement file retry procedure', type: 'Workflow', area: 'Payments platform',
      ownerId: 'u-theo', status: 'Verified', coverage: 81, source: 'Interview with Theo Brooks',
      description: 'How to safely re-request settlement files from a processor when the nightly transfer fails, without double-booking.',
      steps: ['Confirm the nightly SFTP job failed in the scheduler', 'Request a re-send through the processor portal using the original batch id', 'Run the dedupe check before importing'],
      exceptions: ['If the batch id is unknown, ask the processor account manager'],
      contacts: ['Processor account manager'],
    }, 40),
    k({
      id: 'k-7', orgId: ACME, title: 'Chargeback dispute escalation', type: 'Exception', area: 'Payments platform',
      ownerId: 'u-theo', status: 'Verified', coverage: 58, source: 'Interview with Theo Brooks',
      description: 'When and how to escalate chargeback disputes above the standard threshold, including evidence packs required by card networks.',
      steps: ['Disputes above $5,000 go to the payments lead', 'Assemble the evidence pack within 7 days'],
    }, 95),
    k({
      id: 'k-8', orgId: ACME, title: 'Lesson: double-charge incident Q1', type: 'Lesson', area: 'Platform reliability',
      ownerId: 'u-ari', status: 'Verified', coverage: 77, source: 'Incident review notes',
      description: 'A retry storm caused duplicate charges. Idempotency keys are now mandatory on every payment write.',
      steps: ['Every payment write must carry an idempotency key', 'Retries use exponential backoff capped at 3 attempts'],
    }, 20),
    k({
      id: 'k-9', orgId: ACME, title: 'Payroll export credentials rotation', type: 'SOP', area: 'Finance operations',
      ownerId: 'u-maya', status: 'Verified', coverage: 85, confidentiality: 'Restricted', source: 'Finance runbook',
      description: 'Restricted: quarterly rotation of the payroll export service account, with the vault path and approval chain.',
      steps: ['Request rotation approval from the finance controller', 'Rotate the key in the vault and update the export job'],
    }, 15),
    // Second tenant — must never be visible to Acme users.
    k({
      id: 'k-g1', orgId: GLOBEX, title: 'Cold-chain shipment exceptions', type: 'Exception', area: 'Logistics',
      ownerId: 'u-omar', status: 'Verified', coverage: 80, source: 'Globex ops manual',
      description: 'Globex-only: handling temperature excursions for refrigerated payment terminals in transit.',
    }, 5),
  ];

  return {
    version: 3,
    orgs: [
      { id: ACME, name: 'Acme Payments', plan: 'Growth' },
      { id: GLOBEX, name: 'Globex Logistics', plan: 'Starter' },
    ],
    users: users.map((u) => ({ ...u, passwordHash: hashPassword(DEMO_PASSWORD) })),
    knowledge,
    interviews: [],
    transfers: [
      {
        id: 't-1', orgId: ACME, title: 'Payments platform continuity', area: 'Payments platform',
        ownerId: 'u-theo', successorId: 'u-samira', status: 'In Progress', due: ahead(18), createdAt: ago(12),
        tasks: [
          { id: 'tt-1', title: 'Shadow settlement exception walkthrough', status: 'Completed', evidence: 'Shadowed on two month-end runs' },
          { id: 'tt-2', title: 'Simulate regional gateway timeout', status: 'In Progress' },
          { id: 'tt-3', title: 'Document failover decision record', status: 'Pending' },
          { id: 'tt-4', title: 'Successor runs a recovery drill', status: 'Pending' },
        ],
      },
      {
        id: 't-2', orgId: ACME, title: 'Renewal exception playbook', area: 'Customer success',
        ownerId: 'u-jordan', successorId: 'u-luis', status: 'In Progress', due: ahead(29), createdAt: ago(6),
        tasks: [
          { id: 'tt-6', title: 'Capture non-standard renewal exceptions', status: 'Completed' },
          { id: 'tt-7', title: 'Walk Luis through credit and ramp cases', status: 'In Progress' },
          { id: 'tt-8', title: 'Refresh the CS playbook source', status: 'Pending' },
        ],
      },
    ],
    documents: [
      { id: 'd-1', orgId: ACME, name: 'Payments handbook v3.pdf', type: 'PDF', status: 'Indexed', sizeBytes: 4_800_000, area: 'Finance operations', text: 'Settlement reconciliation runs on the first business day. Delayed payouts are routed to Payments Operations.', uploadedBy: 'u-maya', updatedAt: ago(2), linkedKnowledgeIds: ['k-1'] },
      { id: 'd-2', orgId: ACME, name: 'Architecture decision log.docx', type: 'DOCX', status: 'Indexed', sizeBytes: 1_200_000, area: 'Platform architecture', text: 'ADR-014: managed queue for event fanout.', uploadedBy: 'u-nina', updatedAt: ago(8), linkedKnowledgeIds: ['k-3'] },
      { id: 'd-3', orgId: ACME, name: 'CS exception playbook.txt', type: 'TXT', status: 'Indexed', sizeBytes: 84_000, area: 'Customer success', text: 'Renewal exceptions for ramp schedules and procurement portals.', uploadedBy: 'u-jordan', updatedAt: ago(0.01), linkedKnowledgeIds: ['k-4'] },
      { id: 'd-g1', orgId: GLOBEX, name: 'Globex ops manual.pdf', type: 'PDF', status: 'Indexed', sizeBytes: 900_000, area: 'Logistics', text: 'Cold chain.', uploadedBy: 'u-omar', updatedAt: ago(3), linkedKnowledgeIds: ['k-g1'] },
    ],
    audit: [
      { id: 'a-1', orgId: ACME, actorId: 'u-marcus', action: 'Knowledge approved', detail: 'Payment reconciliation workflow was verified by Marcus Hill', tone: 'success', at: ago(0.02) },
      { id: 'a-2', orgId: ACME, actorId: null, action: 'Critical risk detected', detail: 'Payments platform needs a second active expert', tone: 'critical', at: ago(0.1) },
      { id: 'a-3', orgId: ACME, actorId: 'u-samira', action: 'Transfer task completed', detail: 'Samira completed the settlement exception walkthrough', tone: 'info', at: ago(1) },
    ],
  };
}
