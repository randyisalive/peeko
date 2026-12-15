import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db';
import {
  exchangeGoogleAuthCode,
  fetchGoogleUserInfo,
  getRequestOrigin,
  isGoogleLoginConfigured,
  OAUTH_STATE_COOKIE,
  verifyLoginOAuthState,
} from '@/lib/auth/google';
import {
  appendQueryParams,
  issueMobileAuthCode,
  upsertGoogleUserAndProvision,
} from '@/lib/auth/mobile';
import { createSession, InactiveAccountError, setSessionCookie } from '@/lib/auth/session';

function redirectWithAuthError(
  origin: string,
  code: string,
  mobileRedirectUri?: string
): NextResponse {
  const target = mobileRedirectUri
    ? appendQueryParams(mobileRedirectUri, { error: code })
    : (() => {
        const url = new URL('/login', origin);
        url.searchParams.set('error', code);
        return url.toString();
      })();
  const res = NextResponse.redirect(target);
  res.cookies.delete(OAUTH_STATE_COOKIE);
  res.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
  return res;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const stateCookie = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
  const pending = verifyLoginOAuthState(stateCookie);
  const mobileRedirectUri = pending?.mobile?.redirectUri;

  try {
    await ensureDbReady();

    if (!isGoogleLoginConfigured()) {
      return redirectWithAuthError(origin, 'not_configured', mobileRedirectUri);
    }

    const sp = req.nextUrl.searchParams;
    if (sp.get('error')) {
      return redirectWithAuthError(origin, 'oauth_denied', mobileRedirectUri);
    }

    const code = sp.get('code');
    const state = sp.get('state');

    if (!code || !state || !pending || pending.state !== state) {
      return redirectWithAuthError(origin, 'oauth_failed', mobileRedirectUri);
    }

    const redirectUri = `${origin}/api/auth/google/callback`;
    const accessToken = await exchangeGoogleAuthCode({
      code,
      codeVerifier: pending.codeVerifier,
      redirectUri,
    });
    const profile = await fetchGoogleUserInfo(accessToken);

    if (!profile.emailVerified) {
      return redirectWithAuthError(origin, 'unverified_email', mobileRedirectUri);
    }

    const authUser = await upsertGoogleUserAndProvision(profile);

    if (pending.mobile) {
      const mobileCode = issueMobileAuthCode({
        userId: authUser.id,
        codeChallenge: pending.mobile.codeChallenge,
      });
      const res = NextResponse.redirect(
        appendQueryParams(pending.mobile.redirectUri, { code: mobileCode })
      );
      res.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
      return res;
    }

    const rawSessionToken = await createSession(authUser.id, req.headers.get('user-agent') || '');
    const res = NextResponse.redirect(new URL(pending.nextPath, origin));
    setSessionCookie(res, rawSessionToken, req);
    res.cookies.set(OAUTH_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
    return res;
  } catch (err) {
    if (err instanceof InactiveAccountError) {
      return redirectWithAuthError(origin, 'account_inactive', mobileRedirectUri);
    }
    console.error('GET /api/auth/google/callback error:', err);
    return redirectWithAuthError(origin, 'oauth_failed', mobileRedirectUri);
  }
}
