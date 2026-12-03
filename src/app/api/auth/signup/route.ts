import { NextResponse } from 'next/server';
import { body, route, setSessionCookie } from '@/lib/auth';
import { sessionInfo, signup } from '@/lib/services';

export const POST = route(async (req) => {
  const user = signup(await body(req));
  return setSessionCookie(NextResponse.json(sessionInfo(user), { status: 201 }), user.id);
});
