import { defineConfig } from '@playwright/test';

const e2ePort = process.env.E2E_PORT || '3100';
const baseURL = `http://127.0.0.1:${e2ePort}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: {
    command: `npx next dev --webpack -p ${e2ePort} -H 127.0.0.1`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      NEXT_DIST_DIR: '.next-e2e',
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
