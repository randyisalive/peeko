export interface TestLoginEnvironment {
  NODE_ENV?: string;
  AUTH_TEST_BYPASS?: string;
}

export function isTestLoginEnabled(env: TestLoginEnvironment = process.env): boolean {
  return env.NODE_ENV === 'development' && env.AUTH_TEST_BYPASS === 'true';
}

export function isAllowedTestLoginEmail(email: string): boolean {
  return email.toLowerCase().endsWith('@finsight.test');
}

export function isAllowedExistingTestUser(googleSub: string): boolean {
  return googleSub.startsWith('test:');
}
