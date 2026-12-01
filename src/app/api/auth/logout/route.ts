import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  revokeSession,
  SESSION_COOKIE_NAME,
} from '@/lib/auth/session';

export async function POST(req: NextRequest) {
  try {
    const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    await revokeSession(rawToken);
    const res = NextResponse.json({ ok: true });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    console.error('POST /api/auth/logout error:', err);
    const res = NextResponse.json({ error: 'Logout failed' }, { status: 500 });
    clearSessionCookie(res);
    return res;
  }
}
