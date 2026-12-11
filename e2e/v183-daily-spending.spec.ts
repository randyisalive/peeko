import { expect, test } from '@playwright/test';

const DAILY_DATE = '2026-04-12';

test.describe('v1.8.3 Daily Spending & Transaction Review', () => {
  test('reviews a selected day, navigates dates, and opens a transaction with that date', async ({
    page,
  }) => {
    test.setTimeout(90_000);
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

    const idrAccount = await page.request.post('/api/accounts', {
      data: { name: 'IDR Cash', type: 'cash', balance: 100_000_000, currency: 'IDR' },
    });
    expect(idrAccount.ok()).toBeTruthy();
    const { account } = await idrAccount.json();
    for (const [date, description, amount, type, accountId] of [
      [DAILY_DATE, 'Coffee with a long merchant name that must truncate', 1_250_000_000, 'expense', account.id],
      [DAILY_DATE, 'Fuel', 650, 'expense', null],
      [DAILY_DATE, 'Taxi', 750, 'expense', null],
      [DAILY_DATE, 'Groceries', 850, 'expense', null],
      [DAILY_DATE, 'Subscription', 30_200, 'expense', null],
      ['2026-04-14', 'Coffee refund', 350, 'income', null],
    ]) {
      const response = await page.request.post('/api/transactions', {
        data: { date, description, amount, type, accountId },
      });
      expect(response.status()).toBe(201);
    }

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
    await page.setViewportSize({ width: 375, height: 820 });
    const today = page.locator('[data-calendar-date] button[aria-current="date"]');
    await expect(today).toBeVisible();
    await expect(today.locator('span').first()).toHaveCSS('text-decoration-line', 'underline');
    await page.setViewportSize({ width: 1280, height: 820 });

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

    const busyDay = page.locator(`[data-calendar-date="${DAILY_DATE}"]`);
    const emptyDay = page.locator('[data-calendar-date="2026-04-13"]');
    const refundDay = page.locator('[data-calendar-date="2026-04-14"]');
    const more = busyDay.getByRole('button', { name: /Show 4 more transactions/ });
    const refund = refundDay.getByRole('button', { name: /Coffee refund.*\+\$3\.50/ });
    await expect(busyDay.getByRole('button', { name: /Expenses: Rp.*\$.*6 transactions/ })).toBeVisible();
    await expect(more).toHaveText('+4 more');
    await expect(emptyDay.getByRole('button')).toHaveCount(1);
    await expect(refund.locator('svg')).toBeVisible();
    await refund.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Edit Transaction' })).toBeVisible();
    await expect(page.getByRole('textbox').filter({ visible: true }).and(page.locator('input[value="Coffee refund"]'))).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dailyDate).toHaveValue('2026-04-14');
    await more.click();
    await expect(dailyDate).toHaveValue(DAILY_DATE);

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(dailyDate).toHaveValue('2026-04-11');
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(dailyDate).toHaveValue(DAILY_DATE);

    for (const width of [320, 375, 430]) {
      await page.setViewportSize({ width, height: 820 });
      const mobileDay = busyDay.getByRole('button');
      await expect(mobileDay).toHaveCount(1);
      await expect(refundDay.getByRole('button')).toHaveCount(1);
      await expect(mobileDay).toHaveAccessibleName(/12\.500\.000.*IDR.*337\.00.*USD.*6 transactions/);
      await expect(page.getByText('Select a date', { exact: true })).toBeHidden();
      await expect(mobileDay.locator('svg:visible')).toHaveCount(width === 320 ? 1 : 2);
      await expect(mobileDay.getByText(width === 320 ? '+5' : '+4', { exact: true }).filter({ visible: true })).toBeVisible();
      const heights = await Promise.all([busyDay, emptyDay, refundDay].map(async (day) => (await day.boundingBox())?.height));
      expect(heights).toEqual([72, 72, 72]);
      for (const mode of ['light', 'dark'] as const) {
        await page.evaluate((themeMode) => {
          document.documentElement.classList.toggle('dark', themeMode === 'dark');
        }, mode);
        await emptyDay.getByRole('button').click();
        await mobileDay.scrollIntoViewIfNeeded();
        const scrollPosition = await page.evaluate(() => window.scrollY);
        await mobileDay.click();
        await expect(mobileDay).toHaveAttribute('aria-pressed', 'true');
        await expect(busyDay).toHaveCSS('background-color', 'rgb(31, 27, 58)');
        await expect(mobileDay).toHaveCSS('color', 'rgb(255, 248, 240)');
        expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);
        await expect(mobileDay.getByText('12,5jt', { exact: true })).toBeVisible();
        await expect(mobileDay.getByText('$337', { exact: true })).toBeVisible();
        expect(await mobileDay.evaluate((button) => Array.from(button.querySelectorAll('span'))
          .every((span) => span.scrollWidth <= span.clientWidth || getComputedStyle(span).display === 'inline'))).toBe(true);
        const horizontalOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(horizontalOverflow, `Daily review overflows at ${width}px in ${mode} mode`).toBe(false);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const mainBottom = (await page.getByRole('main').boundingBox())!;
        const bar = (await page.getByRole('navigation', { name: 'Mobile navigation' }).boundingBox())!;
        expect(mainBottom.y + mainBottom.height - bar.y).toBeGreaterThanOrEqual(64);
      }
    }
    await page.setViewportSize({ width: 1280, height: 820 });
    await expect(more).toHaveText('+4 more');
    await expect(page.getByText('Select a date', { exact: true })).toBeVisible();
    expect((await busyDay.boundingBox())?.height).toBe(128);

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
