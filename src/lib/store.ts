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

export interface OrgSettings {
  /** Days until an approved item is due for re-verification. */
  reviewIntervalDays: 30 | 60 | 90 | 180;
  /** Show numbered source citations in assistant answers. */
  showCitations: boolean;
  /** Let people pause interviews and resume them later. */
  allowResume: boolean;
  /** Mode pre-selected when starting an interview. */
  defaultInterviewMode: 'text' | 'voice';
  /** Require a note when a reviewer rejects or requests changes. */
  requireReviewNote: boolean;
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  reviewIntervalDays: 90,
  showCitations: true,
  allowResume: true,
  defaultInterviewMode: 'text',
  requireReviewNote: false,
};

export interface Org { id: string; name: string; plan: string; settings?: Partial<OrgSettings> }

export function orgSettings(org?: Org): OrgSettings {
  return { ...DEFAULT_ORG_SETTINGS, ...(org?.settings ?? {}) };
}
export interface User { id: string; orgId: string; name: string; email: string; role: Role; team: string; passwordHash?: string }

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
  /** Knowledge items this document is evidence for. */
  linkedKnowledgeIds?: string[];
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

const STORE_VERSION = 3;
const dataFile = process.env.BRAINBRIDGE_DATA_FILE || path.join(process.cwd(), '.data', 'store.json');
const BLOB_PATH = 'brainbridge/store.json';
/** On Vercel, state lives in Vercel Blob so every instance shares it. */
const useBlob =
  Boolean(process.env.BLOB_READ_WRITE_TOKEN) &&
  (process.env.BRAINBRIDGE_STORAGE === 'blob' || (Boolean(process.env.VERCEL) && process.env.BRAINBRIDGE_STORAGE !== 'file'));

declare global {
  // eslint-disable-next-line no-var
  var __bbStore: StoreShape | undefined;
  // eslint-disable-next-line no-var
  var __bbBlob: { etag: string | null; dirty: boolean } | undefined;
}
const blobState = (globalThis.__bbBlob ??= { etag: null, dirty: false });

/** Fill fields added after a store was first written, so older data keeps working. */
function normalize(data: StoreShape): StoreShape {
  for (const d of data.documents) d.linkedKnowledgeIds ??= [];
  for (const o of data.orgs) o.settings ??= {};
  return data;
}

function load(): StoreShape {
  if (globalThis.__bbStore) return globalThis.__bbStore;
  let data: StoreShape | null = null;
  if (!useBlob) {
    try {
      const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8')) as StoreShape;
      if (parsed.version === STORE_VERSION) data = normalize(parsed);
    } catch {
      /* first run */
    }
  }
  if (!data) {
    data = buildSeed();
    globalThis.__bbStore = data;
    persist(data);
  }
  globalThis.__bbStore = data;
  return data;
}

function persist(data: StoreShape) {
  if (useBlob) {
    blobState.dirty = true;
    return;
  }
  if (process.env.BRAINBRIDGE_DATA_FILE === ':memory:') return;
  try {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    const tmp = `${dataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, dataFile);
  } catch (err) {
    console.warn('[BrainBridge] could not persist store:', (err as Error).message);
  }
}

/** Pull the latest shared state before handling a request (no-op for file storage). */
export async function syncIn() {
  if (!useBlob) return;
  const { get } = await import('@vercel/blob');
  const res = await get(BLOB_PATH, {
    access: 'private',
    useCache: false,
    ...(blobState.etag && globalThis.__bbStore ? { ifNoneMatch: blobState.etag } : {}),
  });
  blobState.dirty = false;
  if (!res) {
    // First run on this store: seed it.
    globalThis.__bbStore = buildSeed();
    blobState.etag = null;
    blobState.dirty = true;
    return;
  }
  if (res.statusCode === 304) return;
  const parsed = JSON.parse(await new Response(res.stream).text()) as StoreShape;
  globalThis.__bbStore = parsed.version === STORE_VERSION ? normalize(parsed) : buildSeed();
  // Compressed reads report a weak ETag (W/"..."); conditional writes need the strong form.
  blobState.etag = res.blob.etag.replace(/^W\//, '');
  if (parsed.version !== STORE_VERSION) blobState.dirty = true;
}

/** Write pending changes. Returns false if another instance wrote first (caller retries). */
export async function flush(): Promise<boolean> {
  if (!useBlob || !blobState.dirty || !globalThis.__bbStore) return true;
  const { put, BlobPreconditionFailedError } = await import('@vercel/blob');
  try {
    const res = await put(BLOB_PATH, JSON.stringify(globalThis.__bbStore), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
      ...(blobState.etag ? { ifMatch: blobState.etag } : {}),
    });
    blobState.etag = res.etag;
    blobState.dirty = false;
    return true;
  } catch (err) {
    blobState.etag = null;
    globalThis.__bbStore = undefined;
    console.warn('[BrainBridge] blob write failed:', (err as Error)?.constructor?.name, (err as Error)?.message);
    if (err instanceof BlobPreconditionFailedError) return false;
    throw err;
  }
}

/** Forget unsaved in-memory changes (used when a request fails part-way). */
export function discardLocal() {
  if (!useBlob) return;
  blobState.etag = null;
  blobState.dirty = false;
  globalThis.__bbStore = undefined;
}

export function db(): StoreShape {
  return load();
}

/** Apply a mutation and persist. */
export function mutate<T>(fn: (data: StoreShape) => T): T {
  const data = load();
  const result = fn(data);
  persist(data);
  return result;
}

/** Restore the seeded demo organizations; workspaces created by sign-up are kept. */
export function resetStore() {
  const current = load();
  const seed = buildSeed();
  const demoOrgs = new Set(seed.orgs.map((o) => o.id));
  const keep = <T extends { orgId: string }>(list: T[]) => list.filter((x) => !demoOrgs.has(x.orgId));
  const demoEmails = new Set(seed.users.map((u) => u.email));
  globalThis.__bbStore = {
    ...seed,
    orgs: [...seed.orgs, ...current.orgs.filter((o) => !demoOrgs.has(o.id))],
    users: [...seed.users, ...keep(current.users).filter((u) => !demoEmails.has(u.email))],
    knowledge: [...seed.knowledge, ...keep(current.knowledge)],
    interviews: [...seed.interviews, ...keep(current.interviews)],
    transfers: [...seed.transfers, ...keep(current.transfers)],
    documents: [...seed.documents, ...keep(current.documents)],
    audit: [...seed.audit, ...keep(current.audit)],
  };
  persist(globalThis.__bbStore);
}

export const DEMO_ORG_IDS = ['org-acme', 'org-globex'];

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
