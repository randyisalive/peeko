import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, ensureDbReady, provisionNewUser } from '@/db';
import { users } from '@/db/schema';
import { isAdminEmail } from '@/lib/auth/admin';
import { isDemoUser } from '@/lib/auth/demo';
import type { GoogleUserProfile } from '@/lib/auth/google';
import { InactiveAccountError, type AuthUser } from '@/lib/auth/session';
import { getAuthSecret, signHmacToken, verifyHmacToken } from '@/lib/security/crypto';

export const MOBILE_AUTH_CODE_TTL_SECONDS = 120;

const PKCE_CHALLENGE_RE = /^[A-Za-z0-9_-]{43,128}$/;
const PKCE_VERIFIER_RE = /^[A-Za-z0-9._~-]{43,128}$/;
const SCHEME_RE = /^[a-z][a-z0-9+.-]*$/;
const BLOCKED_SCHEMES = new Set([
  'http',
  'https',
  'javascript',
  'data',
  'file',
  'vbscript',
  'blob',
]);
const MAX_CONSUMED_CODES = 5000;

interface MobileAuthCodePayload {
  typ: 'mobile_code';
  jti: string;
  userId: string;
  codeChallenge: string;
  exp: number;
}

const consumedMobileCodeJtis = new Map<string, number>();

export function isValidPkceChallenge(value?: string | null): value is string {
  return typeof value === 'string' && PKCE_CHALLENGE_RE.test(value);
}

export function isValidPkceVerifier(value?: string | null): value is string {
  return typeof value === 'string' && PKCE_VERIFIER_RE.test(value);
}

export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  if (!isValidPkceVerifier(codeVerifier) || !isValidPkceChallenge(codeChallenge)) {
    return false;
  }
  const derived = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const derivedBuf = Buffer.from(derived, 'utf8');
  const challengeBuf = Buffer.from(codeChallenge, 'utf8');
  if (derivedBuf.length !== challengeBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, challengeBuf);
}

export function getAllowedMobileSchemes(opts?: {
  nodeEnv?: string;
  extraSchemes?: string;
}): Set<string> {
  const schemes = new Set<string>(['peeko']);
  const env = opts?.nodeEnv ?? process.env.NODE_ENV;
  if (env !== 'production') {
    schemes.add('exp');
    schemes.add('exps');
  }

  const rawExtra = opts?.extraSchemes ?? process.env.MOBILE_OAUTH_REDIRECT_SCHEMES ?? '';
  for (const part of rawExtra.split(',')) {
    const scheme = part.trim().toLowerCase();
    if (scheme && SCHEME_RE.test(scheme) && !BLOCKED_SCHEMES.has(scheme)) {
      schemes.add(scheme);
    }
  }

  return schemes;
}

export function validateMobileRedirectUri(
  raw?: string | null,
  opts?: { nodeEnv?: string; extraSchemes?: string }
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  if (/[\s\u0000-\u001F\u007F]/.test(trimmed) || trimmed.includes('#')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.hash) return null;

  const scheme = parsed.protocol.endsWith(':')
    ? parsed.protocol.slice(0, -1).toLowerCase()
    : parsed.protocol.toLowerCase();

  if (BLOCKED_SCHEMES.has(scheme)) return null;
  if (!getAllowedMobileSchemes(opts).has(scheme)) return null;

  return parsed.toString();
}

export function appendQueryParams(baseUrl: string, params: Record<string, string>): string {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

export function issueMobileAuthCode(
  params: {
    userId: string;
    codeChallenge: string;
    ttlSeconds?: number;
  },
  secret = getAuthSecret()
): string {
  const ttl = params.ttlSeconds ?? MOBILE_AUTH_CODE_TTL_SECONDS;
  const payload: MobileAuthCodePayload = {
    typ: 'mobile_code',
    jti: crypto.randomUUID(),
    userId: params.userId,
    codeChallenge: params.codeChallenge,
    exp: Math.floor(Date.now() / 1000) + ttl,
  };
  return signHmacToken(payload, secret);
}

function pruneConsumedCodes(nowSec: number): void {
  for (const [jti, exp] of consumedMobileCodeJtis.entries()) {
    if (exp <= nowSec) {
      consumedMobileCodeJtis.delete(jti);
    }
  }
  while (consumedMobileCodeJtis.size >= MAX_CONSUMED_CODES) {
    const oldestKey = consumedMobileCodeJtis.keys().next().value;
    if (oldestKey === undefined) break;
    consumedMobileCodeJtis.delete(oldestKey);
  }
}

export function consumeMobileAuthCode(
  params: { code: string; codeVerifier: string },
  secret = getAuthSecret()
): { userId: string } | null {
  const parsed = verifyHmacToken<MobileAuthCodePayload>(params.code, secret);
  const nowSec = Math.floor(Date.now() / 1000);
  pruneConsumedCodes(nowSec);

  if (
    !parsed ||
    parsed.typ !== 'mobile_code' ||
    typeof parsed.jti !== 'string' ||
    !parsed.jti ||
    typeof parsed.userId !== 'string' ||
    !parsed.userId ||
    typeof parsed.codeChallenge !== 'string' ||
    typeof parsed.exp !== 'number' ||
    parsed.exp <= nowSec
  ) {
    return null;
  }

  if (consumedMobileCodeJtis.has(parsed.jti)) {
    return null;
  }

  if (!verifyPkceS256(params.codeVerifier, parsed.codeChallenge)) {
    return null;
  }

  consumedMobileCodeJtis.set(parsed.jti, parsed.exp);
  return { userId: parsed.userId };
}

export function getAllowedGoogleClientIds(): string[] {
  const candidates = [
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID,
    process.env.GOOGLE_ANDROID_CLIENT_ID,
  ];
  const unique = new Set<string>();
  for (const value of candidates) {
    const trimmed = value?.trim();
    if (trimmed) unique.add(trimmed);
  }
  return [...unique];
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleUserProfile> {
  const allowedClientIds = getAllowedGoogleClientIds();
  if (allowedClientIds.length === 0) {
    throw new Error('Google sign-in is not configured on this server.');
  }

  const url = new URL('https://oauth2.googleapis.com/tokeninfo');
  url.searchParams.set('id_token', idToken);

  const res = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Invalid Google ID token.');
  }

  const json = (await res.json()) as {
    sub?: string;
    aud?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
    picture?: string;
    exp?: string | number;
  };

  if (!json.aud || !allowedClientIds.includes(json.aud)) {
    throw new Error('Google ID token audience mismatch.');
  }

  const expSec = typeof json.exp === 'number' ? json.exp : Number(json.exp);
  if (!Number.isFinite(expSec) || expSec <= Math.floor(Date.now() / 1000)) {
    throw new Error('Google ID token has expired.');
  }

  const emailVerified = json.email_verified === true || json.email_verified === 'true';
  if (!emailVerified) {
    throw new Error('Google account email is not verified.');
  }

  if (!json.sub || !json.email) {
    throw new Error('Google ID token is missing required subject or email fields.');
  }

  const normalizedEmail = json.email.trim().toLowerCase();
  const fallbackName = normalizedEmail.split('@')[0] || 'Peeko User';

  return {
    sub: json.sub,
    email: normalizedEmail,
    emailVerified: true,
    name: json.name?.trim() || fallbackName,
    picture: json.picture?.trim() || '',
  };
}

export async function upsertGoogleUserAndProvision(
  profile: GoogleUserProfile
): Promise<AuthUser> {
  await ensureDbReady();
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

  return {
    id: userId,
    email: profile.email,
    name: profile.name,
    avatarUrl: profile.picture,
  };
}

export function buildMobileSessionResponse(
  user: AuthUser,
  rawToken: string,
  expiresInSeconds: number
): NextResponse {
  const res = NextResponse.json({
    token: rawToken,
    tokenType: 'Bearer',
    expiresIn: expiresInSeconds,
    user: {
      ...user,
      isAdmin: isAdminEmail(user.email),
      isDemo: isDemoUser(user),
    },
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
