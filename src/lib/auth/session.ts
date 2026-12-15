import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt } from 'drizzle-orm';
import { db, ensureDbReady } from '@/db';
import { sessions, users } from '@/db/schema';
import { SESSION_COOKIE_NAME } from '@/lib/security/crypto';
import { DEMO_SESSION_TTL_SECONDS, isDemoEmail } from './demo';

export { SESSION_COOKIE_NAME };

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const LAST_SEEN_TOUCH_MS = 15 * 60 * 1000;
const BEARER_HEADER_RE = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/i;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = 'Admin access required') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class InactiveAccountError extends ForbiddenError {
  constructor() {
    super('This account is inactive.');
  }
}

export function isUnauthorizedError(err: unknown): err is UnauthorizedError {
  return err instanceof UnauthorizedError || (err instanceof Error && err.name === 'UnauthorizedError');
}

export function isForbiddenError(err: unknown): err is ForbiddenError {
  return err instanceof ForbiddenError || (err instanceof Error && err.name === 'ForbiddenError');
}

export function unauthorizedResponse(message = 'Authentication required'): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbiddenResponse(message = 'Admin access required'): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function handleApiError(err: unknown, contextLabel: string, fallbackMessage: string): NextResponse {
  if (isUnauthorizedError(err)) {
    return unauthorizedResponse(err.message);
  }
  if (isForbiddenError(err)) {
    return forbiddenResponse(err.message);
  }
  console.error(`${contextLabel} error:`, err);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isHttpsRequest(req: NextRequest): boolean {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (forwardedProto) return forwardedProto === 'https';
  return req.nextUrl.protocol === 'https:';
}

export function setSessionCookie(
  res: NextResponse,
  rawToken: string,
  req: NextRequest,
  maxAgeSeconds = SESSION_TTL_SECONDS
): void {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: maxAgeSeconds,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.delete(SESSION_COOKIE_NAME);
}

export async function createSession(
  userId: string,
  userAgent = '',
  ttlSeconds = SESSION_TTL_SECONDS
): Promise<string> {
  await ensureDbReady();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

  await db.transaction(async (tx) => {
    // Hold the account lock through insertion so deactivation can revoke every session.
    const [user] = await tx
      .select({ isActive: users.isActive })
      .from(users)
      .where(eq(users.id, userId))
      .for('share');
    if (!user) throw new UnauthorizedError();
    if (!user.isActive) throw new InactiveAccountError();

    await tx.insert(sessions).values({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      userAgent: userAgent.slice(0, 300),
      expiresAt,
      lastSeenAt: now,
      createdAt: now,
    });
  });

  return rawToken;
}

export async function revokeSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  await ensureDbReady();
  const tokenHash = hashSessionToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await ensureDbReady();
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export function extractBearerToken(req: NextRequest): string | undefined {
  const header = req.headers.get('authorization')?.trim();
  if (!header) return undefined;
  const match = BEARER_HEADER_RE.exec(header);
  return match?.[1];
}

export async function readRequestSessionToken(req?: NextRequest): Promise<string | undefined> {
  if (req) {
    return extractBearerToken(req) ?? req.cookies.get(SESSION_COOKIE_NAME)?.value;
  }
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value;
}

export async function getSessionUser(req?: NextRequest): Promise<AuthUser | null> {
  const rawToken = await readRequestSessionToken(req);
  if (!rawToken) return null;

  await ensureDbReady();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      lastSeenAt: sessions.lastSeenAt,
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now), eq(users.isActive, true)));

  const match = rows[0];
  if (!match) return null;

  if (now.getTime() - match.lastSeenAt.getTime() > LAST_SEEN_TOUCH_MS) {
    const ttlSeconds = isDemoEmail(match.email) ? DEMO_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS;
    const extendedExpiry = new Date(now.getTime() + ttlSeconds * 1000);
    await db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: extendedExpiry })
      .where(eq(sessions.id, match.sessionId))
      .catch(() => {});
  }

  return {
    id: match.id,
    email: match.email,
    name: match.name,
    avatarUrl: match.avatarUrl,
  };
}

export async function requireUser(req?: NextRequest): Promise<AuthUser> {
  const user = await getSessionUser(req);
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}
