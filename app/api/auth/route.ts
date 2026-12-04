import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, getDashboardPassword } from '../../../lib/auth';

export async function POST(req: NextRequest) {
  let password = '';

  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const body = await req.json().catch(() => null);
    password = typeof body?.password === 'string' ? body.password : '';
  } else {
    const form = await req.formData().catch(() => null);
    password = form?.get('password')?.toString() ?? '';
  }

  if (password !== getDashboardPassword()) {
    return NextResponse.json({ ok: false, error: 'Wrong password' }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, getDashboardPassword(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.nextUrl.protocol === 'https:',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  });
  return res;
}
