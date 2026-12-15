import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { isValidPkceChallenge, validateMobileRedirectUri } from '@/lib/auth/mobile';
import { getAuthSecret, signHmacToken, verifyHmacToken } from '@/lib/security/crypto';

export const OAUTH_STATE_COOKIE = 'finsight_oauth_state';

export interface GoogleMobileOAuthState {
  redirectUri: string;
  codeChallenge: string;
}

export interface GoogleLoginOAuthState {
  state: string;
  codeVerifier: string;
  nextPath: string;
  exp: number;
  mobile?: GoogleMobileOAuthState;
}

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
}

export function isGoogleLoginConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

/**
 * Resolves the external request origin safely behind TLS reverse proxies (e.g., Nginx/Cloudflare)
 * as well as local dev without rewriting across multiple allowed custom domains.
 */
export function getRequestOrigin(req: NextRequest): string {
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();

  if (forwardedHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(forwardedHost)) {
    const proto = forwardedProto === 'http' || forwardedProto === 'https' ? forwardedProto : 'https';
    return `${proto}://${forwardedHost}`;
  }

  const hostHeader = req.headers.get('host')?.split(',')[0]?.trim();
  if (hostHeader && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(hostHeader)) {
    const proto =
      forwardedProto === 'http' || forwardedProto === 'https'
        ? forwardedProto
        : req.nextUrl.protocol === 'https:'
          ? 'https'
          : 'http';
    if (!hostHeader.startsWith('0.0.0.0')) {
      return `${proto}://${hostHeader}`;
    }
  }

  const configuredAppUrl = process.env.APP_URL?.trim();
  if (configuredAppUrl) {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // ignore invalid APP_URL
    }
  }

  return req.nextUrl.origin;
}

export function sanitizeNextPath(nextParam: string | null | undefined): string {
  if (!nextParam) return '/';
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  return trimmed.startsWith('/login') ? '/' : trimmed;
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function signLoginOAuthState(
  payload: GoogleLoginOAuthState,
  secret = getAuthSecret()
): string {
  return signHmacToken(payload, secret);
}

export function verifyLoginOAuthState(
  token: string | undefined,
  secret = getAuthSecret()
): GoogleLoginOAuthState | null {
  const parsed = verifyHmacToken<GoogleLoginOAuthState>(token, secret);
  if (
    !parsed ||
    typeof parsed.state !== 'string' ||
    typeof parsed.codeVerifier !== 'string' ||
    typeof parsed.exp !== 'number' ||
    parsed.exp <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  let mobile: GoogleMobileOAuthState | undefined;
  if (parsed.mobile !== undefined) {
    if (!parsed.mobile || typeof parsed.mobile !== 'object') {
      return null;
    }
    const validRedirectUri = validateMobileRedirectUri(parsed.mobile.redirectUri);
    if (!validRedirectUri || !isValidPkceChallenge(parsed.mobile.codeChallenge)) {
      return null;
    }
    mobile = {
      redirectUri: validRedirectUri,
      codeChallenge: parsed.mobile.codeChallenge,
    };
  }

  return {
    state: parsed.state,
    codeVerifier: parsed.codeVerifier,
    nextPath: sanitizeNextPath(parsed.nextPath),
    exp: parsed.exp,
    ...(mobile ? { mobile } : {}),
  };
}

export function buildGoogleLoginUrl(params: {
  origin: string;
  state: string;
  codeChallenge: string;
  clientId?: string;
}): string {
  const clientId = params.clientId ?? process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
  const redirectUri = `${params.origin}/api/auth/google/callback`;
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';

  const body = new URLSearchParams({
    code: params.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
    grant_type: 'authorization_code',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || 'Failed to exchange Google code');
  }

  return json.access_token;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserProfile> {
  const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Google user profile (${res.status})`);
  }

  const json = (await res.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!json.sub || !json.email) {
    throw new Error('Google profile is missing required subject or email fields.');
  }

  const normalizedEmail = json.email.trim().toLowerCase();
  const fallbackName = normalizedEmail.split('@')[0] || 'Peeko User';

  return {
    sub: json.sub,
    email: normalizedEmail,
    emailVerified: json.email_verified === true,
    name: json.name?.trim() || fallbackName,
    picture: json.picture?.trim() || '',
  };
}
