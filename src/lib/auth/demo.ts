import crypto from 'node:crypto';

export const DEMO_EMAIL_DOMAIN = 'peeko.demo';
export const DEMO_GOOGLE_SUB_PREFIX = 'demo:';
export const DEMO_SESSION_TTL_SECONDS = 24 * 60 * 60;
export const DEMO_USER_MAX_AGE_MS = 36 * 60 * 60 * 1000;

/**
 * Returns true unless ENABLE_DEMO_MODE is explicitly disabled ('false', '0', 'off', or 'no').
 */
export function isDemoModeEnabled(raw = process.env.ENABLE_DEMO_MODE): boolean {
  if (raw === undefined || raw === null) return true;
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return true;
  return !['false', '0', 'off', 'no'].includes(normalized);
}

/**
 * Identifies ephemeral sandbox demo accounts by their reserved @peeko.demo email domain.
 */
export function isDemoEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}

/**
 * Returns true if the given user object represents an ephemeral demo account.
 */
export function isDemoUser(user: { email?: string | null } | null | undefined): boolean {
  return isDemoEmail(user?.email);
}

/**
 * Builds unique credentials for an isolated demo session user.
 */
export function createDemoUserIdentity(randomId = crypto.randomUUID()): {
  id: string;
  googleSub: string;
  email: string;
  name: string;
} {
  return {
    id: randomId,
    googleSub: `${DEMO_GOOGLE_SUB_PREFIX}${randomId}`,
    email: `demo-${randomId.slice(0, 12)}@${DEMO_EMAIL_DOMAIN}`,
    name: 'Demo Explorer',
  };
}
