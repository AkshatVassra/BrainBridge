import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { db, discardLocal, flush, syncIn, type Role, type User } from './store';

export const SESSION_COOKIE = 'bb_session';
const SESSION_DAYS = 7;

function secret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  // Fallback: derive a key from the server-only Blob token, so production never uses a public default.
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return crypto.createHash('sha256').update(`bb-session:${process.env.BLOB_READ_WRITE_TOKEN}`).digest('hex');
  }
  if (process.env.VERCEL) throw new Error('Set AUTH_SECRET (or connect a Blob store) in production');
  return 'brainbridge-local-dev-secret';
}

export { hashPassword, verifyPassword } from './password';

// ---------------------------------------------------------------- sessions

const sign = (payload: string) => crypto.createHmac('sha256', secret()).update(payload).digest('base64url');

export function createSessionToken(userId: string) {
  const payload = `${userId}.${Date.now() + SESSION_DAYS * 86_400_000}`;
  return `${payload}.${sign(payload)}`;
}

export function readSessionToken(token?: string | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = sign(`${userId}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}

export function setSessionCookie(res: NextResponse, userId: string) {
  res.cookies.set(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}

/**
 * Resolves the signed-in user. The org is always derived from that user on
 * the server, so a client cannot choose a tenant.
 */
export async function currentUser(): Promise<User> {
  const jar = await cookies();
  const id = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  const user = id ? db().users.find((u) => u.id === id) : undefined;
  if (!user) throw new HttpError(401, 'Please sign in.');
  return user;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function requireRole(user: User, roles: Role[], action: string) {
  if (!roles.includes(user.role)) {
    throw new HttpError(403, `${user.role} role cannot ${action}. Requires: ${roles.join(', ')}.`);
  }
}

function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof SyntaxError) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  console.error('[BrainBridge]', err);
  return NextResponse.json({ error: 'Something went wrong on the server. Please try again.' }, { status: 500 });
}

/**
 * Wraps a route handler: loads shared state, runs the handler, saves changes.
 * If another server instance saved first, it reloads and retries.
 */
export function route<C = unknown>(
  fn: (req: Request, ctx: C) => Promise<unknown> | unknown
) {
  return async (req: Request, ctx: C) => {
    const raw = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text();
    for (let attempt = 0; attempt < 10; attempt++) {
      // Back off with jitter when another instance saved at the same moment.
      if (attempt) await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * attempt));
      try {
        await syncIn();
        const clone = new Request(req.url, { method: req.method, headers: req.headers, body: raw || undefined });
        const result = await fn(clone, ctx);
        if (!(await flush())) continue; // conflict: retry on fresh state
        if (result instanceof Response) return result;
        return NextResponse.json(result ?? { ok: true }, { status: req.method === 'POST' ? 201 : 200 });
      } catch (err) {
        discardLocal();
        return errorResponse(err);
      }
    }
    return NextResponse.json({ error: 'The server was busy. Please try again.' }, { status: 503 });
  };
}

/** Authenticated route: resolves the user first. */
export function handle<C = unknown>(fn: (req: Request, user: User, ctx: C) => Promise<unknown> | unknown) {
  return route<C>(async (req, ctx) => fn(req, await currentUser(), ctx));
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  const text = await req.text();
  return (text ? JSON.parse(text) : {}) as T;
}
