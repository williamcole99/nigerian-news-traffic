import { NextRequest, NextResponse } from 'next/server';

/**
 * Optional access gate. Set DASHBOARD_PASSWORD and share
 *   https://your-host/?key=<password>
 * The first visit sets a cookie; after that the plain URL works for 30 days.
 */
export function middleware(req: NextRequest) {
  const secret = process.env.DASHBOARD_PASSWORD;
  if (!secret) return NextResponse.next();

  const cookie = req.cookies.get('dash_key')?.value;
  if (cookie === secret) return NextResponse.next();

  const key = req.nextUrl.searchParams.get('key');
  if (key === secret) {
    const url = req.nextUrl.clone();
    url.searchParams.delete('key');
    const res = NextResponse.redirect(url);
    res.cookies.set('dash_key', secret, { httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', maxAge: 60 * 60 * 24 * 30, path: '/' });
    return res;
  }
  return new NextResponse('Unauthorized', { status: 401 });
}

export const config = { matcher: ['/', '/api/live'] };
