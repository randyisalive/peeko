import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import { users } from '@/db/schema';
import { createSession, setSessionCookie } from '@/lib/auth/session';

const testLoginSchema = z.object({
  email: z.string().email().max(200),
  name: z.string().trim().min(1).max(120).optional(),
});

export async function POST(req: NextRequest) {
  const testBypassAllowed =
    process.env.AUTH_TEST_BYPASS === 'true' &&
    (process.env.NODE_ENV !== 'production' || process.env.E2E_ALLOW_TEST_LOGIN === '1');
  if (!testBypassAllowed) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    await ensureDbReady();
    const json = await req.json().catch(() => ({}));
    const parsed = testLoginSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid test-login payload' }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const name = parsed.data.name || email.split('@')[0] || 'Test User';
    const googleSub = `test:${email}`;
    const nowIso = new Date().toISOString();

    let [user] = await db.select().from(users).where(eq(users.email, email));
    if (!user) {
      const userId = crypto.randomUUID();
      await db.insert(users).values({
        id: userId,
        googleSub,
        email,
        name,
        avatarUrl: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      [user] = await db.select().from(users).where(eq(users.id, userId));
    }

    await provisionNewUser(user.id);
    const rawToken = await createSession(user.id, req.headers.get('user-agent') || 'playwright-e2e');

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
    });
    setSessionCookie(res, rawToken, req);
    return res;
  } catch (err) {
    console.error('POST /api/auth/test-login error:', err);
    return NextResponse.json({ error: 'Test login failed' }, { status: 500 });
  }
}
