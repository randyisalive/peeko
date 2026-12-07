import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import { users } from '@/db/schema';
import {
  exchangeGoogleAuthCode,
  fetchGoogleUserInfo,
  getRequestOrigin,
  isGoogleLoginConfigured,
  OAUTH_STATE_COOKIE,
  verifyLoginOAuthState,
} from '@/lib/auth/google';
import { createSession, InactiveAccountError, setSessionCookie } from '@/lib/auth/session';

function redirectWithAuthError(origin: string, code: string): NextResponse {
  const url = new URL('/login', origin);
  url.searchParams.set('error', code);
  const res = NextResponse.redirect(url);
  res.cookies.delete(OAUTH_STATE_COOKIE);
  res.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
  return res;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);

  try {
    await ensureDbReady();

    if (!isGoogleLoginConfigured()) {
      return redirectWithAuthError(origin, 'not_configured');
    }

    const sp = req.nextUrl.searchParams;
    if (sp.get('error')) {
      return redirectWithAuthError(origin, 'oauth_denied');
    }

    const code = sp.get('code');
    const state = sp.get('state');
    const stateCookie = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
    const pending = verifyLoginOAuthState(stateCookie);

    if (!code || !state || !pending || pending.state !== state) {
      return redirectWithAuthError(origin, 'oauth_failed');
    }

    const redirectUri = `${origin}/api/auth/google/callback`;
    const accessToken = await exchangeGoogleAuthCode({
      code,
      codeVerifier: pending.codeVerifier,
      redirectUri,
    });
    const profile = await fetchGoogleUserInfo(accessToken);

    if (!profile.emailVerified) {
      return redirectWithAuthError(origin, 'unverified_email');
    }

    const nowIso = new Date().toISOString();
    let [existing] = await db.select().from(users).where(eq(users.googleSub, profile.sub));
    if (!existing) {
      [existing] = await db.select().from(users).where(eq(users.email, profile.email));
    }

    let userId: string;
    if (existing) {
      if (!existing.isActive) throw new InactiveAccountError();
      userId = existing.id;
      await db
        .update(users)
        .set({
          googleSub: profile.sub,
          email: profile.email,
          name: profile.name,
          avatarUrl: profile.picture,
          updatedAt: nowIso,
        })
        .where(eq(users.id, existing.id));
    } else {
      userId = crypto.randomUUID();
      await db.insert(users).values({
        id: userId,
        googleSub: profile.sub,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.picture,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    await provisionNewUser(userId);

    const rawSessionToken = await createSession(userId, req.headers.get('user-agent') || '');
    const res = NextResponse.redirect(new URL(pending.nextPath, origin));
    setSessionCookie(res, rawSessionToken, req);
    res.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
    return res;
  } catch (err) {
    if (err instanceof InactiveAccountError) {
      return redirectWithAuthError(origin, 'account_inactive');
    }
    console.error('GET /api/auth/google/callback error:', err);
    return redirectWithAuthError(origin, 'oauth_failed');
  }
}
