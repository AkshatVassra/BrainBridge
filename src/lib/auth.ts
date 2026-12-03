import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { db, type Role, type User } from './store';

export const SESSION_COOKIE = 'bb_user';
const DEFAULT_USER = 'u-priya';

/**
 * Demo authentication: the session cookie names a seeded user. The org is
 * always derived from that user server-side, so a client cannot choose a
 * tenant. The identity boundary is isolated here so SSO can replace it.
 */
export async function currentUser(): Promise<User> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value || DEFAULT_USER;
  const store = db();
  return store.users.find((u) => u.id === id) ?? store.users.find((u) => u.id === DEFAULT_USER)!;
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

/** Wrap a route handler: resolves the user and maps errors to JSON responses. */
export function handle<C = unknown>(fn: (req: Request, user: User, ctx: C) => Promise<unknown> | unknown) {
  return async (req: Request, ctx: C) => {
    try {
      const user = await currentUser();
      const result = await fn(req, user, ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true }, { status: req.method === 'POST' ? 201 : 200 });
    } catch (err) {
      if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
      if (err instanceof SyntaxError) return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
      console.error('[BrainBridge]', err);
      return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  return (await req.json()) as T;
}
