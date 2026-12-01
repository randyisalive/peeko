import { expect, test } from '@playwright/test';

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test.describe('Phase 8 — Receipts Vault, Monthly Budget Overrides, Annual Insights & Trash Recovery', () => {
  let activeProfileId = 1;

  test.beforeEach(async ({ page }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'e2e-phase8@finsight.test', name: 'E2E Phase 8 User' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const cfgRes = await page.request.get('/api/settings');
    expect(cfgRes.ok()).toBeTruthy();
    const cfgJson = (await cfgRes.json()) as { settings: { activeProfileId?: number } };
    activeProfileId = cfgJson.settings.activeProfileId || 1;
  });

  test('attaches & previews a receipt, exports Year-End Tax ZIP, sets monthly budget override, and soft-deletes/restores via Trash', async ({
    page,
  }) => {
    const seedRes = await page.request.post('/api/seed', { data: { action: 'load_sample' } });
    expect(seedRes.ok()).toBeTruthy();

    await page.goto('/transactions');
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    await page.getByPlaceholder('0.00').fill('42.50');
    await page.getByPlaceholder(/Trader Joes/i).fill('Phase8 Receipt Supplies');
    await page.getByRole('switch', { name: 'Save for tax time or work reimbursement' }).click();
    await page.getByRole('button', { name: 'Add Transaction' }).last().click();

    await expect(
      page.getByText('Phase8 Receipt Supplies').filter({ visible: true }).first()
    ).toBeVisible();

    await page.getByRole('button', { name: 'Receipts for Phase8 Receipt Supplies' }).click();
    await expect(page.getByText('Receipts: Phase8 Receipt Supplies')).toBeVisible();

    const fileInput = page.locator('input[type="file"]').last();
    await fileInput.setInputFiles({
      name: 'receipt-test.png',
      mimeType: 'image/png',
      buffer: ONE_PIXEL_PNG,
    });
    await expect(page.getByText('receipt-test.png')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();

    const year = String(new Date().getFullYear());
    const zipRes = await page.request.get(
      `/api/analytics/tax?year=${year}&format=zip&profileId=${activeProfileId}`
    );
    expect(zipRes.ok()).toBeTruthy();
    expect(zipRes.headers()['content-type']).toContain('application/zip');
    const zipBuf = await zipRes.body();
    expect(zipBuf.subarray(0, 2).toString('utf8')).toBe('PK');

    await page.getByRole('button', { name: 'Monthly Budgets' }).click();
    await page.getByRole('button', { name: 'Customize This Month' }).click();
    const groceriesInput = page.getByLabel(/Groceries override for/i);
    await groceriesInput.click();
    await groceriesInput.fill('999');
    await groceriesInput.locator('..').locator('..').locator('..').getByRole('button', { name: 'Set', exact: true }).click();
    await expect(page.getByText('Overridden').first()).toBeVisible();

    await page.getByRole('button', { name: 'Transactions' }).first().click();
    const row = page.locator('tr', { hasText: 'Phase8 Receipt Supplies' });
    await expect(row).toBeVisible();

    const accountsBeforeRes = await page.request.get(`/api/accounts?profileId=${activeProfileId}`);
    const accountsBefore = (await accountsBeforeRes.json()) as {
      accounts: Array<{ id: number; balance: number }>;
    };

    await row.getByRole('button', { name: 'Delete transaction' }).click();
    await expect(page.getByText('Moved transaction to Trash.')).toBeVisible();
    await expect(row).toBeHidden();

    await page.getByRole('button', { name: /^Trash/ }).click();
    await expect(page.getByText('Deleted Transactions (Trash)')).toBeVisible();
    await expect(page.getByText('Phase8 Receipt Supplies').last()).toBeVisible();
    await page.getByRole('button', { name: 'Restore', exact: true }).first().click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    await expect(page.locator('tr', { hasText: 'Phase8 Receipt Supplies' })).toBeVisible();
    const accountsAfterRes = await page.request.get(`/api/accounts?profileId=${activeProfileId}`);
    const accountsAfter = (await accountsAfterRes.json()) as {
      accounts: Array<{ id: number; balance: number }>;
    };
    expect(accountsAfter.accounts).toEqual(accountsBefore.accounts);

    await page.goto('/analytics');
    await page.getByRole('button', { name: 'Year-in-Review' }).click();
    await expect(page.getByText('Net Worth Waterfall')).toBeVisible();

    await page.goto('/settings');
    await expect(page.getByText('Data Health & Database Check')).toBeVisible();
    await expect(page.getByText('Self-Hosted Alert Webhooks (Opt-In)')).toBeVisible();
    await expect(page.getByLabel('Workspace profile')).toHaveCount(0);
    await expect(page.getByText('Combined Overview')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add Workspace' })).toHaveCount(0);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/transactions');
    const heading = page.locator('h1');
    const xBefore = (await heading.boundingBox())!.x;
    await page.getByRole('combobox', { name: 'Filter by type' }).click();
    const xOpen = (await heading.boundingBox())!.x;
    const lockedStyles = await page.evaluate(() => {
      const cs = getComputedStyle(document.body);
      return { marginRight: cs.marginRight, paddingRight: cs.paddingRight };
    });
    expect(lockedStyles).toEqual({ marginRight: '0px', paddingRight: '0px' });
    expect(xOpen).toBe(xBefore);
    await page.keyboard.press('Escape');
    const xAfter = (await heading.boundingBox())!.x;
    expect(xAfter).toBe(xBefore);
  });

  test('renders Phase 8 forms and pages without horizontal overflow at 360px and 412px in light & dark mode', async ({
    page,
  }) => {
    const seedRes = await page.request.post('/api/seed', { data: { action: 'load_sample' } });
    expect(seedRes.ok()).toBeTruthy();

    const viewports = [
      { width: 360, height: 800 },
      { width: 412, height: 915 },
    ];
    const routes = ['/transactions', '/analytics', '/settings'];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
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
          expect(
            hasOverflow,
            `Horizontal overflow on ${route} at ${vp.width}px in ${mode} mode`
          ).toBe(false);
        }

        await page.getByRole('button', { name: 'Open alerts center' }).click();
        await expect(page.getByText('Alerts Center')).toBeVisible();
        const backdropBox = await page.getByTestId('alerts-drawer-backdrop').boundingBox();
        expect(backdropBox).not.toBeNull();
        expect(backdropBox!.width).toBeGreaterThanOrEqual(vp.width - 2);
        expect(backdropBox!.height).toBeGreaterThanOrEqual(vp.height - 2);
        await page.getByRole('button', { name: 'Rules' }).click();
        const drawerOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(drawerOverflow).toBe(false);
        await page.getByRole('button', { name: 'Close alerts center' }).click();
      }
    }
  });
});
