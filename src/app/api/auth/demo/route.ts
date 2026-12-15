import { NextRequest, NextResponse } from 'next/server';
import { and, eq, like, lt } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { settings, users } from '@/db/schema';
import { loadSampleData } from '@/db/seed';
import { APP_VERSION } from '@/lib/app/releases';
import {
  createDemoUserIdentity,
  DEMO_GOOGLE_SUB_PREFIX,
  DEMO_SESSION_TTL_SECONDS,
  DEMO_USER_MAX_AGE_MS,
  isDemoModeEnabled,
} from '@/lib/auth/demo';
import { createSession, setSessionCookie } from '@/lib/auth/session';

export async function POST(req: NextRequest) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json(
      { error: 'Demo mode is disabled on this server.' },
      { status: 403 }
    );
  }

  try {
    await ensureDbReady();

    // Prune stale ephemeral demo users so unauthenticated demo trials do not accumulate.
    const cutoffIso = new Date(Date.now() - DEMO_USER_MAX_AGE_MS).toISOString();
    await db
      .delete(users)
      .where(and(like(users.googleSub, `${DEMO_GOOGLE_SUB_PREFIX}%`), lt(users.createdAt, cutoffIso)))
      .catch(() => {});

    const nowIso = new Date().toISOString();
    const identity = createDemoUserIdentity();

    await db.insert(users).values({
      id: identity.id,
      googleSub: identity.googleSub,
      email: identity.email,
      name: identity.name,
      avatarUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await loadSampleData(identity.id);
    await db
      .update(settings)
      .set({
        onboardingCompleted: true,
        lastSeenVersion: APP_VERSION,
        updatedAt: nowIso,
      })
      .where(eq(settings.userId, identity.id));

    const rawToken = await createSession(
      identity.id,
      req.headers.get('user-agent') || 'demo-mode',
      DEMO_SESSION_TTL_SECONDS
    );

    const isMobileClient =
      req.headers.get('x-peeko-client') === 'mobile' ||
      req.nextUrl.searchParams.get('client') === 'mobile';

    const userPayload = {
      id: identity.id,
      email: identity.email,
      name: identity.name,
      avatarUrl: '',
      isAdmin: false,
      isDemo: true,
    };

    const res = NextResponse.json(
      isMobileClient
        ? {
            token: rawToken,
            tokenType: 'Bearer',
            expiresIn: DEMO_SESSION_TTL_SECONDS,
            user: userPayload,
          }
        : {
            user: userPayload,
          }
    );
    if (isMobileClient) {
      res.headers.set('Cache-Control', 'no-store');
    }
    setSessionCookie(res, rawToken, req, DEMO_SESSION_TTL_SECONDS);
    return res;
  } catch (err) {
    console.error('POST /api/auth/demo error:', err);
    return NextResponse.json({ error: 'Failed to start demo session' }, { status: 500 });
  }
}
