/**
 * BrainBridge persistent store.
 *
 * A single JSON document persisted to `.data/store.json` (override with
 * BRAINBRIDGE_DATA_FILE). Every record carries an `orgId`; all service
 * functions take the org from the authenticated session, never from the
 * client, which is how tenant isolation is enforced.
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildSeed } from './seed';

export type Role = 'Admin' | 'Manager' | 'Reviewer' | 'Employee' | 'Successor' | 'HR';
export type KnowledgeStatus = 'Draft' | 'Review' | 'Verified' | 'Outdated' | 'Archived' | 'Rejected';

export interface Org { id: string; name: string; plan: string }
export interface User { id: string; orgId: string; name: string; email: string; role: Role; team: string }

export interface KnowledgeVersion {
  version: number;
  description: string;
  steps: string[];
  exceptions: string[];
  contacts: string[];
  editedBy: string;
  at: string;
}

export interface KnowledgeRecord {
  id: string;
  orgId: string;
  title: string;
  type: string;
  area: string;
  ownerId: string;
  status: KnowledgeStatus;
  confidentiality: 'Internal' | 'Restricted';
  coverage: number;
  description: string;
  steps: string[];
  exceptions: string[];
  contacts: string[];
  gaps: string[];
  source: string;
  sourceInterviewId?: string;
  createdAt: string;
  updatedAt: string;
  reviewDate: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  reviewNote?: string;
  versions: KnowledgeVersion[];
}

export interface InterviewMessage { role: 'assistant' | 'user'; slot?: string; text: string; at: string }

export interface InterviewRecord {
  id: string;
  orgId: string;
  userId: string;
  area: string;
  topic: string;
  mode: 'text' | 'voice';
  status: 'In Progress' | 'Completed';
  messages: InterviewMessage[];
  coverage: Record<string, boolean>;
  askedSlots: string[];
  knowledgeId?: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransferTask { id: string; title: string; status: 'Pending' | 'In Progress' | 'Completed'; evidence?: string }

export interface TransferRecord {
  id: string;
  orgId: string;
  title: string;
  area: string;
  ownerId: string;
  successorId: string;
  status: 'Planned' | 'In Progress' | 'Ready for verification' | 'Verified';
  due: string;
  tasks: TransferTask[];
  readinessNote?: string;
  verifiedBy?: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  orgId: string;
  name: string;
  type: string;
  status: 'Indexed' | 'Processing' | 'Failed';
  sizeBytes: number;
  area: string;
  text: string;
  uploadedBy: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  orgId: string;
  actorId: string | null;
  action: string;
  detail: string;
  tone: 'success' | 'critical' | 'info' | 'violet';
  at: string;
}

export interface StoreShape {
  version: number;
  orgs: Org[];
  users: User[];
  knowledge: KnowledgeRecord[];
  interviews: InterviewRecord[];
  transfers: TransferRecord[];
  documents: DocumentRecord[];
  audit: AuditEvent[];
}

const STORE_VERSION = 2;
const dataFile =
  process.env.BRAINBRIDGE_DATA_FILE ||
  (process.env.VERCEL ? path.join('/tmp', 'brainbridge-store.json') : path.join(process.cwd(), '.data', 'store.json'));

declare global {
  // eslint-disable-next-line no-var
  var __bbStore: StoreShape | undefined;
}

function load(): StoreShape {
  if (globalThis.__bbStore) return globalThis.__bbStore;
  let data: StoreShape | null = null;
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8')) as StoreShape;
    if (parsed.version === STORE_VERSION) data = parsed;
  } catch {
    /* first run */
  }
  if (!data) {
    data = buildSeed();
    persist(data);
  }
  globalThis.__bbStore = data;
  return data;
}

function persist(data: StoreShape) {
  if (process.env.BRAINBRIDGE_DATA_FILE === ':memory:') return;
  try {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    const tmp = `${dataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, dataFile);
  } catch (err) {
    // Read-only or ephemeral filesystems: keep serving from memory.
    console.warn('[BrainBridge] could not persist store:', (err as Error).message);
  }
}

export function db(): StoreShape {
  return load();
}

/** Apply a mutation and persist atomically. */
export function mutate<T>(fn: (data: StoreShape) => T): T {
  const data = load();
  const result = fn(data);
  persist(data);
  return result;
}

export function resetStore() {
  globalThis.__bbStore = buildSeed();
  persist(globalThis.__bbStore);
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function audit(
  data: StoreShape,
  orgId: string,
  actorId: string | null,
  action: string,
  detail: string,
  tone: AuditEvent['tone'] = 'info'
) {
  data.audit.unshift({ id: newId('a'), orgId, actorId, action, detail, tone, at: new Date().toISOString() });
  if (data.audit.length > 500) data.audit.length = 500;
}
