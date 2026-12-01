import { describe, expect, it } from 'vitest';
import { isAdminEmail, parseAdminEmails } from '../admin';
import { ForbiddenError, handleApiError, isForbiddenError } from '../session';

describe('admin allowlist & 403 authorization helpers', () => {
  it('parses comma-separated ADMIN_EMAILS case-insensitively and ignores blanks', () => {
    const parsed = parseAdminEmails(' Admin@Example.COM , ops@finsight.app , invalid ,, ');
    expect(Array.from(parsed)).toEqual(['admin@example.com', 'ops@finsight.app']);
  });

  it('matches admin emails only when present in ADMIN_EMAILS', () => {
    const allowlist = 'owner@finsight.app, triage@finsight.app';
    expect(isAdminEmail('OWNER@finsight.app', allowlist)).toBe(true);
    expect(isAdminEmail('triage@finsight.app', allowlist)).toBe(true);
    expect(isAdminEmail('user@finsight.app', allowlist)).toBe(false);
    expect(isAdminEmail('user@finsight.app', '')).toBe(false);
    expect(isAdminEmail(null, allowlist)).toBe(false);
  });

  it('converts ForbiddenError into HTTP 403 responses', async () => {
    const err = new ForbiddenError('Admins only');
    expect(isForbiddenError(err)).toBe(true);
    const res = handleApiError(err, 'GET /api/admin/bug-reports', 'Fallback');
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Admins only');
  });
});
