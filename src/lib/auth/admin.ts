import type { NextRequest } from 'next/server';
import { isDemoEmail } from './demo';
import { ForbiddenError, requireUser, type AuthUser } from './session';

/**
 * Parses a comma-separated ADMIN_EMAILS allowlist into normalized lowercase email strings.
 */
export function parseAdminEmails(raw = process.env.ADMIN_EMAILS): Set<string> {
  if (!raw) return new Set();
  const list = raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0 && item.includes('@'));
  return new Set(list);
}

/**
 * Returns true if the given email matches the configured ADMIN_EMAILS allowlist.
 */
export function isAdminEmail(
  email: string | null | undefined,
  rawAdminEmails = process.env.ADMIN_EMAILS
): boolean {
  if (!email || isDemoEmail(email)) return false;
  const allowlist = parseAdminEmails(rawAdminEmails);
  if (allowlist.size === 0) return false;
  return allowlist.has(email.trim().toLowerCase());
}

/**
 * Requires both an authenticated session and an email listed in ADMIN_EMAILS.
 */
export async function requireAdmin(req?: NextRequest): Promise<AuthUser> {
  const user = await requireUser(req);
  if (!isAdminEmail(user.email)) {
    throw new ForbiddenError('Admin privileges are required to access this resource');
  }
  return user;
}
