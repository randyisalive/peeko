import { expect, test } from '@playwright/test';

const DAILY_DATE = '2026-04-12';

test.describe('v1.8.3 Daily Spending & Transaction Review', () => {
  test('reviews a selected day, navigates dates, and opens a transaction with that date', async ({
    page,
  }) => {
    const email = `daily-review-${Date.now()}@finsight.test`;
    const login = await page.request.post('/api/auth/test-login', {
      data: { email, name: 'Daily Review User' },
    });
    expect(login.ok()).toBeTruthy();

    const description = `Daily review coffee ${Date.now()}`;
    const created = await page.request.post('/api/transactions', {
      data: {
        date: DAILY_DATE,
        amount: 1250,
        type: 'expense',
        description,
      },
    });
    expect(created.status()).toBe(201);

    const settingsLoaded = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/settings') &&
        response.request().method() === 'GET' &&
        response.ok()
    );
    await page.goto('/transactions');
    await settingsLoaded;
    const dailyToggle = page.getByRole('radio', { name: 'Daily review' });
    await expect(dailyToggle).toBeVisible();
    await dailyToggle.click();

    const dailyDate = page.locator('input[type="date"]').first();
    const selectedMonthLoad = page.waitForResponse(
      (response) =>
        response.url().includes('/api/transactions') &&
        response.url().includes('month=2026-04') &&
        response.request().method() === 'GET'
    );
    await dailyDate.fill(DAILY_DATE);
    await selectedMonthLoad;
    await expect(dailyDate).toHaveValue(DAILY_DATE);
    await expect(page.getByRole('region', { name: 'Daily spending review' })).toBeVisible();
    await expect(page.getByRole('table').getByText(description, { exact: true })).toBeVisible();
    await expect(page.getByText('Expenses', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(dailyDate).toHaveValue('2026-04-11');
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(dailyDate).toHaveValue(DAILY_DATE);

    for (const width of [360, 412]) {
      await page.setViewportSize({ width, height: 820 });
      for (const mode of ['light', 'dark'] as const) {
        await page.evaluate((themeMode) => {
          document.documentElement.classList.toggle('dark', themeMode === 'dark');
        }, mode);
        const horizontalOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(horizontalOverflow, `Daily review overflows at ${width}px in ${mode} mode`).toBe(false);
      }
    }
    await page.setViewportSize({ width: 1280, height: 820 });

    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'New Transaction' })).toBeVisible();
    await expect(page.locator('input[type="date"]').last()).toHaveValue(DAILY_DATE);
  });

  test('saves the per-user daily review preference and hides the daily view when disabled', async ({
    page,
  }) => {
    const email = `daily-preference-${Date.now()}@finsight.test`;
    const login = await page.request.post('/api/auth/test-login', {
      data: { email, name: 'Daily Preference User' },
    });
    expect(login.ok()).toBeTruthy();

    const settingsResponse = await page.request.get('/api/settings');
    expect(settingsResponse.ok()).toBeTruthy();
    const settingsJson = (await settingsResponse.json()) as {
      settings: { dailySpendingEnabled: boolean };
    };
    expect(settingsJson.settings.dailySpendingEnabled).toBe(true);

    await page.goto('/settings');
    const dailySwitch = page.getByRole('switch', { name: 'Daily spending review' });
    await expect(dailySwitch).toBeChecked();
    await dailySwitch.click();
    const disableSave = page.waitForResponse(
      (response) => response.url().endsWith('/api/settings') && response.request().method() === 'PATCH'
    );
    await page.locator('#settings-main-form').getByRole('button', { name: 'Save Settings' }).click();
    await disableSave;
    await expect(dailySwitch).not.toBeChecked();

    await page.goto('/transactions');
    await expect(page.getByRole('radio', { name: 'Daily review' })).toHaveCount(0);

    await page.goto('/settings');
    const enableSwitch = page.getByRole('switch', { name: 'Daily spending review' });
    await expect(enableSwitch).not.toBeChecked();
    await enableSwitch.click();
    const enableSave = page.waitForResponse(
      (response) => response.url().endsWith('/api/settings') && response.request().method() === 'PATCH'
    );
    await page.locator('#settings-main-form').getByRole('button', { name: 'Save Settings' }).click();
    await enableSave;

    const persistedSettings = await page.request.get('/api/settings');
    const persistedJson = (await persistedSettings.json()) as {
      settings: { dailySpendingEnabled: boolean };
    };
    expect(persistedJson.settings.dailySpendingEnabled).toBe(true);
  });
});
