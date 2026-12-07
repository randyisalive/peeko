import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import { users } from '@/db/schema';
import { isAdminEmail, parseAdminEmails } from '@/lib/auth/admin';
import { createSession, setSessionCookie } from '@/lib/auth/session';

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const adminEmail = Array.from(parseAdminEmails()).find((email) => isAdminEmail(email));
  if (!adminEmail) {
    return NextResponse.json({ error: 'Configure ADMIN_EMAILS to use development admin login' }, { status: 503 });
  }

  try {
    await ensureDbReady();
    const nowIso = new Date().toISOString();
    let [user] = await db.select().from(users).where(eq(users.email, adminEmail));

    if (!user) {
      const userId = crypto.randomUUID();
      await db.insert(users).values({
        id: userId,
        googleSub: `dev-admin:${adminEmail}`,
        email: adminEmail,
        name: adminEmail.split('@')[0] || 'Admin',
        avatarUrl: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      [user] = await db.select().from(users).where(eq(users.id, userId));
    }

    await provisionNewUser(user.id);
    const rawToken = await createSession(user.id, req.headers.get('user-agent') || 'development-admin');
    const res = NextResponse.json({ ok: true });
    setSessionCookie(res, rawToken, req);
    return res;
  } catch (err) {
    console.error('POST /api/auth/dev-admin error:', err);
    return NextResponse.json({ error: 'Development admin login failed' }, { status: 500 });
  }
}
