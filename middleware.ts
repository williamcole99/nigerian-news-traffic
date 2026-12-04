import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, getDashboardPassword } from './lib/auth';

const PUBLIC_PATHS = ['/login', '/api/auth'];

export function middleware(req: NextRequest) {
  const secret = getDashboardPassword();
  const { pathname, searchParams } = req.nextUrl;

  if (req.cookies.get(AUTH_COOKIE)?.value === secret) {
    if (pathname === '/login') {
      return NextResponse.redirect(new URL('/', req.url));
    }
    return NextResponse.next();
  }

  const key = searchParams.get('key');
  if (key === secret) {
    const url = req.nextUrl.clone();
    url.searchParams.delete('key');
    const res = NextResponse.redirect(url);
    res.cookies.set(AUTH_COOKIE, secret, {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.nextUrl.protocol === 'https:',
      maxAge: 60 * 60 * 24 * 30,
      path: '/',
    });
    return res;
  }

  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const login = new URL('/login', req.url);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
