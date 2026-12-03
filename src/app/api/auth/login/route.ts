import { NextResponse } from 'next/server';
import { body, route, setSessionCookie } from '@/lib/auth';
import { login, sessionInfo } from '@/lib/services';

export const POST = route(async (req) => {
  const user = login(await body(req));
  return setSessionCookie(NextResponse.json(sessionInfo(user)), user.id);
});
