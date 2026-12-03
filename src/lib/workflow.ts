export const knowledgeAreas = [
  'Payments platform',
  'Finance operations',
  'Customer success',
  'Platform architecture',
  'Engineering enablement',
  'Platform reliability',
] as const;

export const knowledgeTypes = [
  'Workflow',
  'Decision',
  'Troubleshooting',
  'Exception',
  'Lesson',
  'SOP',
] as const;

export const knowledgeStatuses = [
  'Draft',
  'Review',
  'Verified',
  'Outdated',
  'Archived',
] as const;

export const workspaceRoles = [
  'Admin',
  'Manager',
  'Reviewer',
  'Employee',
  'Successor',
  'HR',
] as const;

export const productLoop = [
  {
    step: '01',
    title: 'Capture',
    href: '/interview',
    label: 'Interviews',
    detail: 'Turn lived expertise into structured evidence.',
  },
  {
    step: '02',
    title: 'Verify',
    href: '/review',
    label: 'Review queue',
    detail: 'A person decides what becomes trusted memory.',
  },
  {
    step: '03',
    title: 'Store',
    href: '/knowledge',
    label: 'Knowledge',
    detail: 'Keep reusable items with owner, source, and review date.',
  },
  {
    step: '04',
    title: 'Evidence',
    href: '/documents',
    label: 'Source documents',
    detail: 'Keep the trail visible behind every item.',
  },
  {
    step: '05',
    title: 'Protect',
    href: '/risk',
    label: 'Continuity risk',
    detail: 'See concentration, staleness, and backup gaps.',
  },
  {
    step: '06',
    title: 'Transfer',
    href: '/transfers',
    label: 'Transfers',
    detail: 'Move capability with a successor and a task sequence.',
  },
  {
    step: '07',
    title: 'Reuse',
    href: '/assistant',
    label: 'Ask BrainBridge',
    detail: 'Answer from approved knowledge, with provenance.',
  },
] as const;

export const interviewPrompts = [
  {
    id: 'q1',
    label: 'Question 01 · trigger',
    prompt: 'What is the first signal you look for when this system starts to drift?',
    hint: 'Start with the moment you notice. Specific details help a future teammate act with confidence.',
  },
  {
    id: 'q2',
    label: 'Question 02 · exception',
    prompt: 'Which exception is missing from the written docs, and how do you actually handle it?',
    hint: 'Name the workaround, the constraint, and who else needs to know.',
  },
  {
    id: 'q3',
    label: 'Question 03 · people',
    prompt: 'Who do you call when this goes sideways, and what do they need from you in the first five minutes?',
    hint: 'Include the role, the artifact, and the decision they are expected to make.',
  },
  {
    id: 'q4',
    label: 'Question 04 · readiness',
    prompt: 'How would you know a successor is ready to own this without you in the room?',
    hint: 'Describe the evidence, not a feeling. What would they have to do, explain, or recover?',
  },
] as const;

export function defaultTransferTasks(title: string) {
  return [
    { id: 'task-1', title: `Shadow the current owner on ${title}`, status: 'Pending' },
    { id: 'task-2', title: 'Capture the exception path in an interview', status: 'Pending' },
    { id: 'task-3', title: 'Link source documents to the knowledge item', status: 'Pending' },
    { id: 'task-4', title: 'Successor completes a dry-run with evidence', status: 'Pending' },
    { id: 'task-5', title: 'Reviewer verifies the transferred item', status: 'Pending' },
  ];
}

export const seededTransferTasks: Record<string, { id: string; title: string; status: string }[]> = {
  't-1': [
    { id: 'tt-1', title: 'Shadow settlement exception walkthrough', status: 'Completed' },
    { id: 'tt-2', title: 'Simulate regional gateway timeout', status: 'In Progress' },
    { id: 'tt-3', title: 'Document failover decision record', status: 'Pending' },
    { id: 'tt-4', title: 'Successor runs a recovery drill', status: 'Pending' },
    { id: 'tt-5', title: 'Reviewer verifies payments continuity item', status: 'Pending' },
  ],
  't-2': [
    { id: 'tt-6', title: 'Capture non-standard renewal exceptions', status: 'Completed' },
    { id: 'tt-7', title: 'Walk Luis through credit and ramp cases', status: 'In Progress' },
    { id: 'tt-8', title: 'Refresh the CS playbook source', status: 'Pending' },
    { id: 'tt-9', title: 'Verify the exception item after review', status: 'Pending' },
  ],
};

/** Demo fallback answers per interview slot (used by "Use sample answer" if the mic or network fails live). */
export const sampleAnswers: Record<string, string> = {
  overview:
    'This is the payments gateway failover. It matters because when a regional processor slows down, checkouts start timing out and merchants lose sales. The first signal is the latency alert when p95 goes above four seconds for five minutes.',
  steps:
    'First I check the processor status dashboard to confirm it is their side. Then I compare p95 latency per region in the monitoring console. Next I switch traffic to the secondary processor with the failover script. Finally I confirm the success rate recovers and post an update in the incident channel.',
  exceptions:
    'If the affected region is the EU, we cannot fail over without compliance sign-off, so I call the compliance on-call first. Unless both processors are degraded, we never fail back during peak hours; instead we wait for the next low-traffic window.',
  contacts:
    'I escalate to the payments on-call lead on Slack and email the processor account manager with the incident id. The finance controller needs a heads-up if settlement could be delayed.',
  tools:
    'I rely on the processor status dashboard, the monitoring console for latency, the failover script in the ops repository, and the incident runbook. Only I have the processor portal admin login, which is a risk.',
  lessons:
    'The most common mistake is failing back too early. I learned the hard way that you should always wait for thirty minutes of stable latency, and never fail back during peak hours.',
  readiness:
    'A successor is ready when they can run a failover drill in staging on their own, explain the EU exception, and fail back safely without me. I would want to see them do one drill with evidence.',
};
