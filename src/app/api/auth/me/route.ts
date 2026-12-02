import { NextRequest, NextResponse } from 'next/server';
import { isAdminEmail } from '@/lib/auth/admin';
import { isDemoUser } from '@/lib/auth/demo';
import {
  clearSessionCookie,
  getSessionUser,
  SESSION_COOKIE_NAME,
} from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      const res = NextResponse.json({ error: 'Authentication required' }, { status: 401 });
      if (req.cookies.has(SESSION_COOKIE_NAME)) {
        clearSessionCookie(res);
      }
      return res;
    }
    return NextResponse.json({
      user: {
        ...user,
        isAdmin: isAdminEmail(user.email),
        isDemo: isDemoUser(user),
      },
    });
  } catch (err) {
    console.error('GET /api/auth/me error:', err);
    return NextResponse.json({ error: 'Failed to inspect session' }, { status: 500 });
  }
}
