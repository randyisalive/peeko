import { expect, test } from '@playwright/test';

function expectRectStable(
  label: string,
  before: { x: number; y: number; width: number; height: number },
  after: { x: number; y: number; width: number; height: number }
) {
  expect(Math.abs(after.x - before.x), `${label} x shifted`).toBeLessThanOrEqual(1);
  expect(Math.abs(after.y - before.y), `${label} y shifted`).toBeLessThanOrEqual(1);
  expect(Math.abs(after.width - before.width), `${label} width shifted`).toBeLessThanOrEqual(1);
  expect(Math.abs(after.height - before.height), `${label} height shifted`).toBeLessThanOrEqual(1);
}

test.describe('v1.6.1 Bug Fixes — Google Drive Connect, Shell Stability & Transfer Currency', () => {
  test('BUG-3: Google Drive OAuth status, validation, redirect URI visibility & callback errors work cleanly on /settings', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'v161-gdrive@finsight.test', name: 'GDrive Tester' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const statusRes = await page.request.get('/api/sync/google-drive/status');
    expect(statusRes.ok()).toBeTruthy();
    const statusJson = (await statusRes.json()) as {
      oauthConfigured: boolean;
      redirectUri: string;
    };
    expect(statusJson.redirectUri).toMatch(/\/api\/sync\/google-drive\/callback$/);

    const authPostRes = await page.request.post('/api/sync/google-drive/auth', {
      data: {
        name: 'My Drive',
        folderId: 'https://drive.google.com/drive/folders/1AbC_def-123?usp=sharing',
        encryptBackup: true,
        schedule: 'manual',
        passphrase: 'abc',
      },
    });
    expect(authPostRes.status()).toBe(400);
    const authPostJson = (await authPostRes.json()) as { error?: string };
    expect(authPostJson.error).toMatch(/GOOGLE_CLIENT_ID|min 4 chars/i);

    if (statusJson.oauthConfigured) {
      const validAuthRes = await page.request.post('/api/sync/google-drive/auth', {
        data: {
          name: 'My Drive',
          folderId: 'https://drive.google.com/drive/folders/1AbC_def-123?usp=sharing',
          encryptBackup: true,
          schedule: 'daily',
          passphrase: 'secret-drive-pass',
        },
      });
      expect(validAuthRes.ok()).toBeTruthy();
      const validJson = (await validAuthRes.json()) as { ok: boolean; authUrl: string };
      expect(validJson.ok).toBe(true);
      const parsedAuthUrl = new URL(validJson.authUrl);
      expect(parsedAuthUrl.origin).toBe('https://accounts.google.com');
      expect(parsedAuthUrl.searchParams.get('redirect_uri')).toBe(statusJson.redirectUri);
      expect(parsedAuthUrl.searchParams.get('scope')).toBe(
        'https://www.googleapis.com/auth/drive.file'
      );
    }

    await page.setViewportSize({ width: 1423, height: 740 });
    await page.goto('/settings');
    await expect(page.getByText('Authorized redirect URI:')).toBeVisible();
    await expect(page.getByText('/api/sync/google-drive/callback')).toBeVisible();

    // Pressing Enter inside Google Drive OAuth mode submits OAuth validation cleanly (not Service Account validation)
    const backupNameInput = page.getByPlaceholder('e.g., My Google Drive');
    await backupNameInput.fill('Personal Drive');
    await backupNameInput.press('Enter');
    await expect(
      page.getByText(/Enter a backup password \(min 4 characters\)|GOOGLE_CLIENT_ID/i)
    ).toBeVisible();
    await expect(page.getByText(/Service Account JSON must include/i)).toHaveCount(0);

    // Callback error query param renders inline alert and cleans URL
    await page.goto('/settings?gdrive_error=Test+Google+Drive+Error');
    await expect(page.getByText('Test Google Drive Error')).toBeVisible();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test('BUG-2: navbar and sidebar do not shift when opening Radix dropdowns or modals on desktop, and mobile layouts stay overflow-free', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'v161-shell@finsight.test', name: 'Shell Tester' },
    });
    expect(loginRes.ok()).toBeTruthy();
    const seedRes = await page.request.post('/api/seed', { data: { action: 'load_sample' } });
    expect(seedRes.ok()).toBeTruthy();

    await page.setViewportSize({ width: 1423, height: 740 });
    await page.goto('/settings');
    await page.waitForLoadState('networkidle');

    // Scroll down first to catch root-overflow sticky snapping bugs
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(150);
    const scrollYBefore = await page.evaluate(() => window.scrollY);
    expect(scrollYBefore).toBeGreaterThan(200);

    const aside = page.locator('aside').first();
    const header = page.locator('header').first();
    const asideBefore = await aside.boundingBox();
    const headerBefore = await header.boundingBox();
    expect(asideBefore).not.toBeNull();
    expect(headerBefore).not.toBeNull();

    // Open a Radix Select dropdown on /settings
    const storageCombo = page.locator('label:text-is("Storage Type") + button[role="combobox"]');
    await storageCombo.scrollIntoViewIfNeeded();
    await storageCombo.click();
    await expect(page.getByRole('listbox')).toBeVisible();

    const asideOnSelect = await aside.boundingBox();
    const headerOnSelect = await header.boundingBox();
    expect(asideOnSelect).not.toBeNull();
    expect(headerOnSelect).not.toBeNull();
    expectRectStable('Sidebar (Radix Select open)', asideBefore!, asideOnSelect!);
    expectRectStable('Navbar (Radix Select open)', headerBefore!, headerOnSelect!);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);

    // Re-scroll to 500 if scrollIntoViewIfNeeded adjusted scrollY, then re-baseline
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(100);
    const asideModalBaseline = await aside.boundingBox();
    const headerModalBaseline = await header.boundingBox();
    expect(asideModalBaseline).not.toBeNull();
    expect(headerModalBaseline).not.toBeNull();

    // Open TransactionModal from header
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    await expect(page.getByRole('heading', { name: 'New Transaction' })).toBeVisible();

    const asideOnModal = await aside.boundingBox();
    const headerOnModal = await header.boundingBox();
    expect(asideOnModal).not.toBeNull();
    expect(headerOnModal).not.toBeNull();
    expectRectStable('Sidebar (Modal open)', asideModalBaseline!, asideOnModal!);
    expectRectStable('Navbar (Modal open)', headerModalBaseline!, headerOnModal!);

    // Open a Radix Select dropdown INSIDE the open modal
    const categoryCombo = page.locator('label:text-is("Category") + button[role="combobox"]');
    await categoryCombo.click();
    await expect(page.getByRole('listbox')).toBeVisible();

    const asideOnNestedSelect = await aside.boundingBox();
    const headerOnNestedSelect = await header.boundingBox();
    expect(asideOnNestedSelect).not.toBeNull();
    expect(headerOnNestedSelect).not.toBeNull();
    expectRectStable('Sidebar (Modal + Radix Select open)', asideModalBaseline!, asideOnNestedSelect!);
    expectRectStable('Navbar (Modal + Radix Select open)', headerModalBaseline!, headerOnNestedSelect!);

    await page.getByRole('option', { name: 'Uncategorized' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close modal' }).click();
    await expect(page.getByRole('heading', { name: 'New Transaction' })).toBeHidden();

    // Verify 360px-412px light & dark modes have zero horizontal overflow
    for (const mode of ['light', 'dark'] as const) {
      await page.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
      for (const vp of [
        { width: 360, height: 800 },
        { width: 412, height: 915 },
      ]) {
        await page.setViewportSize(vp);
        for (const route of ['/settings', '/transactions']) {
          await page.goto(route);
          await page.waitForLoadState('networkidle');
          const hasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth
          );
          expect(hasOverflow, `Overflow on ${route} at ${vp.width}px in ${mode}`).toBe(false);
        }
      }
    }
  });

  test('BUG-1: transfer transaction currency follows From account and updates cross-currency balances accurately', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'v161-transfer@finsight.test', name: 'Transfer Tester' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
    expect(resetRes.ok()).toBeTruthy();

    const settingsRes = await page.request.patch('/api/settings', {
      data: { currency: 'IDR', theme: 'light' },
    });
    expect(settingsRes.ok()).toBeTruthy();

    const fxRes = await page.request.put('/api/fx-rates', {
      data: {
        rates: [
          { currency: 'USD', rateToBase: 1 },
          { currency: 'IDR', rateToBase: 0.0000625 },
        ],
      },
    });
    expect(fxRes.ok()).toBeTruthy();

    const usdAccRes = await page.request.post('/api/accounts', {
      data: {
        name: 'USD Checking',
        type: 'checking',
        balance: 50000, // $500.00
        currency: 'USD',
      },
    });
    expect(usdAccRes.ok()).toBeTruthy();

    const idrAccRes = await page.request.post('/api/accounts', {
      data: {
        name: 'IDR Savings',
        type: 'savings',
        balance: 100000000, // Rp 1,000,000
        currency: 'IDR',
      },
    });
    expect(idrAccRes.ok()).toBeTruthy();

    await page.setViewportSize({ width: 1423, height: 740 });
    await page.goto('/transactions');
    await page.waitForLoadState('networkidle');

    // Open Add Transaction -> Transfer mode
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    await expect(page.getByRole('heading', { name: 'New Transaction' })).toBeVisible();
    await page.getByRole('radio', { name: 'Transfer' }).click();

    const fromCombo = page
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^From Account$/ }) })
      .getByRole('combobox');
    const toCombo = page
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^To Account$/ }) })
      .getByRole('combobox');

    // Select USD Checking as From Account -> Amount (USD) & $
    await fromCombo.click();
    await page.getByRole('option', { name: /USD Checking/ }).click();
    await expect(page.locator('label', { hasText: 'Amount (USD)' })).toBeVisible();
    await expect(page.locator('form span', { hasText: /^\$$/ })).toBeVisible();

    // Switch From Account to IDR Savings -> Amount (IDR) & Rp
    await fromCombo.click();
    await page.getByRole('option', { name: /IDR Savings/ }).click();
    await expect(page.locator('label', { hasText: 'Amount (IDR)' })).toBeVisible();
    await expect(page.locator('form span', { hasText: /^Rp$/ })).toBeVisible();

    // Switch back to USD Checking (From) and IDR Savings (To)
    await fromCombo.click();
    await page.getByRole('option', { name: /USD Checking/ }).click();
    await toCombo.click();
    await page.getByRole('option', { name: /IDR Savings/ }).click();

    // Fill $100.00 transfer and verify cross-currency preview
    await page.getByPlaceholder('0.00').first().fill('100');
    await page.getByPlaceholder(/Trader Joes/i).fill('Transfer USD to IDR');
    await expect(page.getByText(/using saved FX rates/i)).toBeVisible();
    await expect(page.getByText(/\(IDR\)/)).toBeVisible();

    const saveTxPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/transactions') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Add Transaction' }).last().click();
    const saveTxRes = await saveTxPromise;
    expect(saveTxRes.status()).toBe(201);

    await expect(page.getByText('USD Checking → IDR Savings').filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/\$100\.00/).filter({ visible: true })).toBeVisible();

    const accAfterFirst = (await (await page.request.get('/api/accounts')).json()) as {
      accounts: Array<{ name: string; balance: number }>;
    };
    expect(accAfterFirst.accounts.find((a) => a.name === 'USD Checking')?.balance).toBe(40000);
    expect(accAfterFirst.accounts.find((a) => a.name === 'IDR Savings')?.balance).toBe(260000000);

    // Reverse transfer: IDR Savings -> USD Checking (Rp 1,600,000 -> $100.00)
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    await page.getByRole('radio', { name: 'Transfer' }).click();
    await fromCombo.click();
    await page.getByRole('option', { name: /IDR Savings/ }).click();
    await expect(page.locator('label', { hasText: 'Amount (IDR)' })).toBeVisible();
    await toCombo.click();
    await page.getByRole('option', { name: /USD Checking/ }).click();
    await page.getByPlaceholder('0').first().fill('1600000');
    await page.getByPlaceholder(/Trader Joes/i).fill('Transfer IDR to USD');

    const reverseTxPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/transactions') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Add Transaction' }).last().click();
    expect((await reverseTxPromise).status()).toBe(201);

    const accAfterReverse = (await (await page.request.get('/api/accounts')).json()) as {
      accounts: Array<{ name: string; balance: number }>;
    };
    expect(accAfterReverse.accounts.find((a) => a.name === 'USD Checking')?.balance).toBe(50000);
    expect(accAfterReverse.accounts.find((a) => a.name === 'IDR Savings')?.balance).toBe(100000000);
  });
});
