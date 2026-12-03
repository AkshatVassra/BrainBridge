import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/login', '/signup'];

/** Pages require a session cookie; the API verifies its signature and returns 401 otherwise. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = Boolean(req.cookies.get('bb_session')?.value);
  if (PUBLIC.includes(pathname)) return NextResponse.next();
  if (!hasSession) {
    const url = new URL('/login', req.url);
    if (pathname !== '/') url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next|favicon\\.ico|.*\\..*).*)'],
};
