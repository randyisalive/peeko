import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  buildGoogleLoginUrl,
  generatePkcePair,
  getRequestOrigin,
  isGoogleLoginConfigured,
  OAUTH_STATE_COOKIE,
  sanitizeNextPath,
  signLoginOAuthState,
  type GoogleMobileOAuthState,
} from '@/lib/auth/google';
import {
  appendQueryParams,
  isValidPkceChallenge,
  validateMobileRedirectUri,
} from '@/lib/auth/mobile';
import { isHttpsRequest } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const isMobile = req.nextUrl.searchParams.get('client') === 'mobile';

  let mobileState: GoogleMobileOAuthState | undefined;
  if (isMobile) {
    const mobileRedirectUri = validateMobileRedirectUri(
      req.nextUrl.searchParams.get('redirect_uri')
    );
    const codeChallenge = req.nextUrl.searchParams.get('code_challenge');

    if (!mobileRedirectUri) {
      return NextResponse.json(
        { error: 'Invalid or disallowed mobile redirect_uri.' },
        { status: 400 }
      );
    }
    if (!isValidPkceChallenge(codeChallenge)) {
      return NextResponse.json(
        { error: 'Invalid PKCE code_challenge.' },
        { status: 400 }
      );
    }

    mobileState = {
      redirectUri: mobileRedirectUri,
      codeChallenge,
    };
  }

  if (!isGoogleLoginConfigured()) {
    if (mobileState) {
      return NextResponse.redirect(
        appendQueryParams(mobileState.redirectUri, { error: 'not_configured' })
      );
    }
    return NextResponse.redirect(new URL('/login?error=not_configured', origin));
  }

  const nextPath = sanitizeNextPath(req.nextUrl.searchParams.get('next'));
  const state = crypto.randomBytes(24).toString('base64url');
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const signedState = signLoginOAuthState({
    state,
    codeVerifier,
    nextPath,
    exp: Math.floor(Date.now() / 1000) + 600,
    ...(mobileState ? { mobile: mobileState } : {}),
  });

  const authUrl = buildGoogleLoginUrl({
    origin,
    state,
    codeChallenge,
  });

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE, signedState, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/api/auth/google',
    maxAge: 600,
  });
  return res;
}
