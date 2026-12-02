import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { isDemoUser } from '@/lib/auth/demo';
import {
  clearSessionCookie,
  getSessionUser,
  revokeSession,
  SESSION_COOKIE_NAME,
} from '@/lib/auth/session';

export async function POST(req: NextRequest) {
  try {
    const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const sessionUser = await getSessionUser(req).catch(() => null);
    await revokeSession(rawToken);
    if (isDemoUser(sessionUser) && sessionUser?.id) {
      await db.delete(users).where(eq(users.id, sessionUser.id)).catch(() => {});
    }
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
