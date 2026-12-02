import { describe, expect, it } from 'vitest';
import { isAdminEmail } from '../admin';
import {
  createDemoUserIdentity,
  DEMO_EMAIL_DOMAIN,
  DEMO_GOOGLE_SUB_PREFIX,
  isDemoEmail,
  isDemoModeEnabled,
  isDemoUser,
} from '../demo';

describe('demo auth helpers & guardrails', () => {
  it('enables demo mode by default and respects explicit disable flags', () => {
    expect(isDemoModeEnabled(undefined)).toBe(true);
    expect(isDemoModeEnabled('')).toBe(true);
    expect(isDemoModeEnabled('true')).toBe(true);
    expect(isDemoModeEnabled('1')).toBe(true);
    expect(isDemoModeEnabled('false')).toBe(false);
    expect(isDemoModeEnabled('0')).toBe(false);
    expect(isDemoModeEnabled('OFF')).toBe(false);
    expect(isDemoModeEnabled(' no ')).toBe(false);
  });

  it('recognizes demo emails and user records safely', () => {
    expect(isDemoEmail(`demo-1234567890ab@${DEMO_EMAIL_DOMAIN}`)).toBe(true);
    expect(isDemoEmail(`  DEMO-USER@${DEMO_EMAIL_DOMAIN} `)).toBe(true);
    expect(isDemoEmail('alice@peeko.app')).toBe(false);
    expect(isDemoEmail('')).toBe(false);
    expect(isDemoEmail(null)).toBe(false);

    expect(isDemoUser({ email: `demo-123@${DEMO_EMAIL_DOMAIN}` })).toBe(true);
    expect(isDemoUser({ email: 'user@gmail.com' })).toBe(false);
    expect(isDemoUser(null)).toBe(false);
  });

  it('generates isolated demo identities', () => {
    const first = createDemoUserIdentity('11111111-2222-3333-4444-555555555555');
    const second = createDemoUserIdentity('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    expect(first.id).toBe('11111111-2222-3333-4444-555555555555');
    expect(first.googleSub).toBe(`${DEMO_GOOGLE_SUB_PREFIX}11111111-2222-3333-4444-555555555555`);
    expect(first.email).toBe('demo-11111111-222@peeko.demo');
    expect(first.name).toBe('Demo Explorer');
    expect(first.email).not.toBe(second.email);
  });

  it('never grants admin privileges to demo accounts even if listed in ADMIN_EMAILS', () => {
    const demoEmail = 'demo-abc123456789@peeko.demo';
    expect(isAdminEmail(demoEmail, demoEmail)).toBe(false);
    expect(isAdminEmail(demoEmail, `admin@peeko.app, ${demoEmail}`)).toBe(false);
    expect(isAdminEmail('admin@peeko.app', `admin@peeko.app, ${demoEmail}`)).toBe(true);
  });
});
