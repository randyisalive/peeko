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
} from '@/lib/auth/google';
import { isHttpsRequest } from '@/lib/auth/session';

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  if (!isGoogleLoginConfigured()) {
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
