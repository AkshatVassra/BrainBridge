import { NextResponse } from 'next/server';
import { body, handle, SESSION_COOKIE } from '@/lib/auth';
import { db } from '@/lib/store';
import { sessionInfo } from '@/lib/services';

export const GET = handle((_req, user) => sessionInfo(user));

export const POST = handle(async (req) => {
  const { userId } = await body<{ userId: string }>(req);
  const user = db().users.find((u) => u.id === userId);
  if (!user) return NextResponse.json({ error: 'Unknown user' }, { status: 404 });
  const res = NextResponse.json(sessionInfo(user));
  res.cookies.set(SESSION_COOKIE, user.id, { httpOnly: true, sameSite: 'lax', path: '/' });
  return res;
});
