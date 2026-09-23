import { Router, type IRouter } from "express";
import {
  AskAssistantBody,
  CreateInterviewBody,
  CreateTransferBody,
  GetDashboardSummaryResponse,
  GetKnowledgeParams,
  GetKnowledgeResponse,
  ListActivityResponse,
  ListDocumentsResponse,
  ListKnowledgeQueryParams,
  ListKnowledgeResponse,
  ListRisksResponse,
  ListTransfersResponse,
} from "@workspace/api-zod";

type KnowledgeItem = {
  id: string;
  title: string;
  type: string;
  area: string;
  owner: string;
  status: "Draft" | "Review" | "Verified" | "Outdated" | "Archived";
  updatedAt: string;
  reviewDate: string;
  coverage: number;
  description: string;
  source: string | null;
  verifiedAt: string | null;
};

const knowledge: KnowledgeItem[] = [
  {
    id: "k-1",
    title: "Payment reconciliation workflow",
    type: "Workflow",
    area: "Finance operations",
    owner: "Maya Chen",
    status: "Verified",
    updatedAt: "2 days ago",
    reviewDate: "Jun 14, 2025",
    coverage: 92,
    description:
      "The month-end flow for matching processor settlements to the ledger, including exception handling for delayed payouts and multi-currency batches.",
    source: "Payments handbook v3",
    verifiedAt: "May 14, 2025",
  },
  {
    id: "k-2",
    title: "Gateway timeout recovery",
    type: "Troubleshooting",
    area: "Payments platform",
    owner: "Theo Brooks",
    status: "Review",
    updatedAt: "5 hours ago",
    reviewDate: "May 28, 2025",
    coverage: 71,
    description:
      "Symptoms, triage steps, and escalation paths for intermittent gateway timeouts across regional payment processors.",
    source: "Interview with Theo Brooks",
    verifiedAt: null,
  },
  {
    id: "k-3",
    title: "Queue selection decision record",
    type: "Decision",
    area: "Platform architecture",
    owner: "Nina Patel",
    status: "Verified",
    updatedAt: "8 days ago",
    reviewDate: "Aug 03, 2025",
    coverage: 88,
    description:
      "Why the platform chose a managed queue for event fanout, with constraints, trade-offs, and the conditions that would trigger a re-evaluation.",
    source: "Architecture decision log",
    verifiedAt: "Apr 03, 2025",
  },
  {
    id: "k-4",
    title: "Enterprise renewal exceptions",
    type: "Exception",
    area: "Customer success",
    owner: "Jordan Lee",
    status: "Outdated",
    updatedAt: "21 days ago",
    reviewDate: "May 08, 2025",
    coverage: 49,
    description:
      "Special handling for contract renewals with non-standard ramp schedules, credits, and procurement requirements.",
    source: "CS playbook",
    verifiedAt: "Jan 08, 2025",
  },
  {
    id: "k-5",
    title: "Incident review facilitation",
    type: "SOP",
    area: "Engineering enablement",
    owner: "Ari Williams",
    status: "Draft",
    updatedAt: "1 day ago",
    reviewDate: "Jun 30, 2025",
    coverage: 64,
    description:
      "A facilitation guide for blameless incident reviews, from timeline reconstruction through action ownership and follow-up.",
    source: "Interview with Ari Williams",
    verifiedAt: null,
  },
];

const risks = [
  {
    id: "r-1",
    title: "Payments platform knowledge concentration",
    owner: "Theo Brooks",
    level: "Critical",
    score: 86,
    area: "Payments platform",
    summary: "One active expert owns 74% of the verified knowledge in a business-critical area.",
    factors: { expertise: 92, documentation: 68, freshness: 54, backup: 88 },
  },
  {
    id: "r-2",
    title: "Customer renewal exceptions are aging",
    owner: "Jordan Lee",
    level: "High",
    score: 71,
    area: "Customer success",
    summary: "Key exceptions have not been re-verified this quarter and have no named backup.",
    factors: { expertise: 63, documentation: 49, freshness: 86, backup: 78 },
  },
  {
    id: "r-3",
    title: "Incident review facilitation is still emerging",
    owner: "Ari Williams",
    level: "Medium",
    score: 44,
    area: "Engineering enablement",
    summary: "A draft playbook exists, but two required scenarios are not yet documented.",
    factors: { expertise: 32, documentation: 58, freshness: 26, backup: 43 },
  },
];

let transfers = [
  {
    id: "t-1",
    title: "Payments platform continuity",
    owner: "Theo Brooks",
    successor: "Samira Okafor",
    status: "In Progress",
    progress: 68,
    due: "Jun 21, 2025",
    taskCount: 8,
    completedTasks: 5,
  },
  {
    id: "t-2",
    title: "Renewal exception playbook",
    owner: "Jordan Lee",
    successor: "Luis Garcia",
    status: "Captured",
    progress: 42,
    due: "Jul 02, 2025",
    taskCount: 6,
    completedTasks: 2,
  },
];

const documents = [
  { id: "d-1", name: "Payments handbook v3.pdf", type: "PDF", status: "Indexed", size: "4.8 MB", updatedAt: "2 days ago", linkedItems: 12 },
  { id: "d-2", name: "Architecture decision log.docx", type: "DOCX", status: "Indexed", size: "1.2 MB", updatedAt: "8 days ago", linkedItems: 8 },
  { id: "d-3", name: "CS exception playbook.txt", type: "TXT", status: "Processing", size: "84 KB", updatedAt: "12 min ago", linkedItems: 0 },
  { id: "d-4", name: "Incident review notes.pdf", type: "PDF", status: "Failed", size: "2.1 MB", updatedAt: "Yesterday", linkedItems: 0 },
];

const activity = [
  { id: "a-1", title: "Knowledge approved", detail: "Payment reconciliation workflow was verified by Priya Shah", time: "18 min ago", tone: "success" },
  { id: "a-2", title: "Critical risk detected", detail: "Payments platform needs a second active expert", time: "2 hours ago", tone: "critical" },
  { id: "a-3", title: "Transfer task completed", detail: "Samira reviewed the settlement exception walkthrough", time: "Yesterday", tone: "info" },
  { id: "a-4", title: "New interview completed", detail: "Ari captured incident review facilitation knowledge", time: "Yesterday", tone: "violet" },
];

const router: IRouter = Router();

router.get("/dashboard/summary", (_req, res) => {
  res.json(
    GetDashboardSummaryResponse.parse({
      areas: 12,
      items: 148,
      verified: 104,
      criticalRisks: 3,
      activeTransfers: transfers.length,
      healthScore: 78,
      healthDelta: 6,
      reviewCount: 14,
    }),
  );
});

router.get("/knowledge", (req, res) => {
  const parsed = ListKnowledgeQueryParams.safeParse(req.query);
  const query = parsed.success ? parsed.data.query?.toLowerCase() : undefined;
  const status = parsed.success ? parsed.data.status : undefined;
  const filtered = knowledge.filter((item) => {
    const matchesQuery = !query || `${item.title} ${item.area} ${item.owner}`.toLowerCase().includes(query);
    const matchesStatus = !status || item.status === status;
    return matchesQuery && matchesStatus;
  });
  res.json(ListKnowledgeResponse.parse(filtered));
});

router.get("/knowledge/:id", (req, res) => {
  const params = GetKnowledgeParams.parse(req.params);
  const item = knowledge.find((candidate) => candidate.id === params.id);
  if (!item) {
    res.status(404).json({ error: "Knowledge item not found" });
    return;
  }
  res.json(GetKnowledgeResponse.parse(item));
});

router.get("/risks", (_req, res) => res.json(ListRisksResponse.parse(risks)));
router.get("/transfers", (_req, res) => res.json(ListTransfersResponse.parse(transfers)));
router.get("/documents", (_req, res) => res.json(ListDocumentsResponse.parse(documents)));
router.get("/activity", (_req, res) => res.json(ListActivityResponse.parse(activity)));

router.post("/transfers", (req, res) => {
  const body = CreateTransferBody.parse(req.body);
  const transfer = {
    id: `t-${transfers.length + 1}`,
    title: body.title,
    owner: "Theo Brooks",
    successor: body.successor,
    status: "Planned",
    progress: 0,
    due: "Jul 15, 2025",
    taskCount: 5,
    completedTasks: 0,
  };
  transfers = [transfer, ...transfers];
  res.status(201).json(transfer);
});

router.post("/assistant/ask", (req, res) => {
  const body = AskAssistantBody.parse(req.body);
  const lower = body.question.toLowerCase();
  const answer = lower.includes("payment") || lower.includes("settlement")
    ? "The current payment reconciliation flow matches processor settlements to the ledger, then routes delayed payouts and multi-currency exceptions to the Payments Operations queue. Theo owns the verified workflow, with Samira currently completing a continuity transfer."
    : "I can answer from approved knowledge only. The closest verified context is the organizational continuity repository; try asking about a workflow, owner, exception, or transfer plan.";
  res.json({
    answer,
    confidence: lower.includes("payment") || lower.includes("settlement") ? "High confidence" : "Limited evidence",
    sources: lower.includes("payment") || lower.includes("settlement")
      ? ["Payment reconciliation workflow", "Payments handbook v3", "Payments platform continuity"]
      : ["Knowledge repository"],
  });
});

router.post("/interviews", (req, res) => {
  const body = CreateInterviewBody.parse(req.body);
  res.status(201).json({
    id: `i-${Date.now()}`,
    area: body.area,
    mode: body.mode,
    status: "In Progress",
    progress: 12,
  });
});

export default router;