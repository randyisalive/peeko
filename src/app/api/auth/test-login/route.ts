import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import { users } from '@/db/schema';
import { createSession, handleApiError, setSessionCookie } from '@/lib/auth/session';
import {
  isAllowedExistingTestUser,
  isAllowedTestLoginEmail,
  isTestLoginEnabled,
} from '@/lib/auth/test-login';

const testLoginSchema = z.object({
  email: z.string().email().max(200),
  name: z.string().trim().min(1).max(120).optional(),
});

export async function POST(req: NextRequest) {
  if (!isTestLoginEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    const json = await req.json().catch(() => ({}));
    const parsed = testLoginSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid test-login payload' }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    if (!isAllowedTestLoginEmail(email)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const name = parsed.data.name || email.split('@')[0] || 'Test User';
    const googleSub = `test:${email}`;
    const nowIso = new Date().toISOString();

    await ensureDbReady();
    let [user] = await db.select().from(users).where(eq(users.email, email));
    if (user && !isAllowedExistingTestUser(user.googleSub)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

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
    return handleApiError(err, 'POST /api/auth/test-login', 'Test login failed');
  }
}
