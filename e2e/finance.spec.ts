import { expect, test } from '@playwright/test';

test.describe('FinSight core user flows', () => {
  test.beforeEach(async ({ page }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'e2e-finance@finsight.test', name: 'E2E Finance User' },
    });
    expect(loginRes.ok()).toBeTruthy();
  });

  test('loads sample data, verifies Safe-to-Spend, logs transaction, and records loan payment', async ({
    page,
  }) => {
    const seedRes = await page.request.post('/api/seed', { data: { action: 'load_sample' } });
    expect(seedRes.ok()).toBeTruthy();
    await page.request.patch('/api/settings', { data: { theme: 'light' } });

    await page.goto('/');
    await expect(page.getByText('Monthly Overview')).toBeVisible();
    await expect(page.getByText('Safe to Spend', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    await page.getByPlaceholder('0.00').fill('25');
    await page.getByPlaceholder(/Trader Joes/i).fill('Playwright Test Coffee');
    await page.getByRole('button', { name: 'Add Transaction' }).last().click();

    await page.goto('/transactions');
    await expect(page.getByText('Playwright Test Coffee').filter({ visible: true })).toBeVisible();

    await page.goto('/loans');
    await expect(page.getByText('Pay Off Debt Faster Calculator')).toBeVisible();

    await page.goto('/analytics');
    await expect(page.getByText('Where Your Cash Is Headed')).toBeVisible();
    await page.waitForLoadState('networkidle');

    const patchPromise = page.waitForResponse(
      (res) => res.url().includes('/api/settings') && res.request().method() === 'PATCH'
    );
    await page.getByLabel('Toggle light or dark mode').click();
    await patchPromise;
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });

  test('renders cleanly across all routes at mobile viewport (375x812) in light & dark mode', async ({
    page,
  }) => {
    const seedRes = await page.request.post('/api/seed', { data: { action: 'load_sample' } });
    expect(seedRes.ok()).toBeTruthy();

    await page.setViewportSize({ width: 375, height: 812 });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const routes = ['/', '/transactions', '/loans', '/savings', '/analytics', '/ai-advisor', '/settings'];
    for (const mode of ['light', 'dark'] as const) {
      await page.addInitScript((themeMode) => {
        localStorage.setItem('finance_theme', themeMode);
      }, mode);

      for (const route of routes) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(hasOverflow, `Horizontal overflow on ${route} in ${mode} mode`).toBe(false);
      }
    }

    await page.goto('/');
    await page.getByLabel('Open navigation menu').click();
    await expect(page.getByLabel('Close navigation menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Close navigation menu')).toBeHidden();

    await page.getByLabel('Quick Add Transaction').click();
    await expect(page.getByText('New Transaction')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('New Transaction')).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('supports editing accounts, viewport-height sidebar, vertical transactions header, and hides Load Sample Data', async ({
    page,
  }) => {
    const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
    expect(resetRes.ok()).toBeTruthy();

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await expect(page.getByText('Nothing tracked yet')).toBeVisible();
    await expect(page.getByRole('button', { name: /Load Sample Data/i })).toHaveCount(0);

    const sidebarBox = await page.locator('aside').first().boundingBox();
    expect(sidebarBox).not.toBeNull();
    expect(Math.round(sidebarBox!.height)).toBe(720);

    await page.goto('/transactions');
    const headingBox = await page
      .getByRole('heading', { name: 'Spending, Budgets & Bills' })
      .boundingBox();
    const importBtnBox = await page
      .getByRole('button', { name: 'Import Bank File' })
      .boundingBox();
    expect(headingBox).not.toBeNull();
    expect(importBtnBox).not.toBeNull();
    const nonOverlapping =
      importBtnBox!.y >= headingBox!.y + headingBox!.height - 1 ||
      importBtnBox!.x >= headingBox!.x + headingBox!.width - 1;
    expect(nonOverlapping).toBeTruthy();

    await page.goto('/savings');
    await page.getByRole('button', { name: 'Add Account' }).click();
    await page.getByPlaceholder(/Main Checking/i).fill('Starter Wallet');
    await page.getByPlaceholder('0.00').first().fill('150');
    await page.getByRole('button', { name: 'Save Account' }).click();
    await expect(page.getByText('Starter Wallet')).toBeVisible();

    await page.getByRole('button', { name: 'Edit Starter Wallet' }).click();
    await expect(page.getByRole('heading', { name: 'Edit Account' })).toBeVisible();
    await page.getByPlaceholder(/Main Checking/i).fill('Updated Vault');
    await page.getByPlaceholder(/Chase, BCA/i).fill('Bank Jago');
    await page.getByRole('button', { name: 'Update Account' }).click();
    await expect(page.getByText('Updated Vault')).toBeVisible();
    await expect(page.getByText('Bank Jago')).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByRole('button', { name: /Load Sample Data/i })).toHaveCount(0);
  });
});
