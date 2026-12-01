import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npx next dev --webpack -p 3100 -H 127.0.0.1',
    url: 'http://127.0.0.1:3100/api/health',
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      DATABASE_URL:
        process.env.E2E_DATABASE_URL ||
        'postgresql://finsight:finsight@127.0.0.1:5432/finsight_test',
      FINSIGHT_ATTACHMENTS_DIR: './data/e2e-attachments',
      AUTH_TEST_BYPASS: 'true',
      E2E_ALLOW_TEST_LOGIN: '1',
      ADMIN_EMAILS: 'admin-e2e@finsight.test',
    },
  },
});
