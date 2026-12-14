import { describe, expect, it } from 'vitest';
import {
  isAllowedExistingTestUser,
  isAllowedTestLoginEmail,
  isTestLoginEnabled,
} from '../test-login';

describe('test login guardrails', () => {
  it('only enables test login in development with the explicit bypass flag', () => {
    expect(isTestLoginEnabled({ NODE_ENV: 'development', AUTH_TEST_BYPASS: 'true' })).toBe(true);
    expect(isTestLoginEnabled({ NODE_ENV: 'production', AUTH_TEST_BYPASS: 'true' })).toBe(false);
    expect(
      isTestLoginEnabled({
        NODE_ENV: 'production',
        AUTH_TEST_BYPASS: 'true',
        ...{ E2E_ALLOW_TEST_LOGIN: '1' },
      })
    ).toBe(false);
    expect(isTestLoginEnabled({ NODE_ENV: 'development', AUTH_TEST_BYPASS: 'false' })).toBe(false);
    expect(isTestLoginEnabled({ NODE_ENV: 'test', AUTH_TEST_BYPASS: 'true' })).toBe(false);
  });

  it('rejects addresses outside the dedicated E2E email domain', () => {
    expect(isAllowedTestLoginEmail('user@finsight.test')).toBe(true);
    expect(isAllowedTestLoginEmail('USER@FINSIGHT.TEST')).toBe(true);
    expect(isAllowedTestLoginEmail('user@example.com')).toBe(false);
    expect(isAllowedTestLoginEmail('user@finsight.test.attacker.invalid')).toBe(false);
  });

  it('rejects an existing account that is not marked as a test identity', () => {
    expect(isAllowedExistingTestUser('test:user@finsight.test')).toBe(true);
    expect(isAllowedExistingTestUser('google:real-user-subject')).toBe(false);
    expect(isAllowedExistingTestUser('')).toBe(false);
  });
});
