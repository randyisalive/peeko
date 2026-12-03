import { expect, test } from '@playwright/test';

test.describe('v1.7.1 Triage — IDR Loan Payment Reduction, Paid-Off Bar & Mobile Modals', () => {
  test('linking an expense transaction (create & edit) in IDR reduces loan balance and updates the paid-off bar', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'v171-loans@finsight.test', name: 'V171 Loan Tester' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
    expect(resetRes.ok()).toBeTruthy();

    const settingsRes = await page.request.patch('/api/settings', {
      data: { currency: 'IDR', theme: 'light', lastSeenVersion: '1.8.2', onboardingCompleted: true },
    });
    expect(settingsRes.ok()).toBeTruthy();

    const accRes = await page.request.post('/api/accounts', {
      data: {
        name: 'Bank JAGO',
        type: 'checking',
        balance: 2_000_000_000, // Rp 20.000.000
        currency: 'IDR',
      },
    });
    expect(accRes.ok()).toBeTruthy();

    const today = new Date().toISOString().slice(0, 10);

    const tunaiRes = await page.request.post('/api/loans', {
      data: {
        name: 'Tunai',
        lender: 'Kredivo',
        loanType: 'personal',
        originalPrincipal: 1_404_693_000, // Rp 14.046.930
        currentBalance: 1_404_693_000,
        apr: 0,
        minimumPayment: 156_077_000, // Rp 1.560.770
        dueDay: 15,
        termMonths: 9,
        startDate: today,
      },
    });
    expect(tunaiRes.ok()).toBeTruthy();
    const { loan: tunaiLoan } = (await tunaiRes.json()) as { loan: { id: number } };

    const jagoRes = await page.request.post('/api/loans', {
      data: {
        name: 'Jago Dana Cepat',
        lender: 'Bank JAGO',
        loanType: 'personal',
        originalPrincipal: 26_739_200, // Rp 267.392
        currentBalance: 26_739_200,
        apr: 0,
        minimumPayment: 3_820_100, // Rp 38.201
        dueDay: 15,
        termMonths: 7,
        startDate: today,
      },
    });
    expect(jagoRes.ok()).toBeTruthy();
    const { loan: jagoLoan } = (await jagoRes.json()) as { loan: { id: number } };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/loans');
    await page.waitForLoadState('networkidle');

    const tunaiCard = page.locator('div.ny-lift', {
      has: page.getByRole('heading', { name: 'Tunai', exact: true }),
    });
    await expect(tunaiCard).toBeVisible();
    await expect(tunaiCard).toContainText(/14\.046\.930/);
    await expect(tunaiCard).toContainText('0% paid off');

    // Open Add Transaction modal from header and pay Tunai with IDR dot separator input
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'New Transaction' })).toBeVisible();

    const amountInput = dialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Amount/ }) })
      .locator('input');
    await amountInput.fill('1.560.770');
    await dialog.getByPlaceholder(/Trader Joes/i).fill('Bayar Kredivo');

    const accountCombo = dialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Account$/ }) })
      .getByRole('combobox');
    await accountCombo.click();
    await page.getByRole('option', { name: /Bank JAGO/ }).click();

    const loanCombo = dialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Counts toward a loan/ }) })
      .getByRole('combobox');
    await loanCombo.click();
    await page.getByRole('option', { name: 'Tunai' }).click();

    let postedBody: Record<string, unknown> | null = null;
    const createTxPromise = page.waitForResponse((res) => {
      if (res.url().endsWith('/api/transactions') && res.request().method() === 'POST') {
        postedBody = res.request().postDataJSON() as Record<string, unknown>;
        return true;
      }
      return false;
    });

    await dialog.getByRole('button', { name: 'Add Transaction' }).click();
    const createTxRes = await createTxPromise;
    expect(createTxRes.status()).toBe(201);
    expect(postedBody).not.toBeNull();
    expect(postedBody!.loanId).toBe(tunaiLoan.id);
    expect(postedBody!.amount).toBe(156_077_000);

    await expect(dialog).toBeHidden();
    await expect(tunaiCard).toContainText(/12\.486\.160/);
    await expect(tunaiCard).toContainText('11.1% paid off');

    await expect(async () => {
      const barWidth = await tunaiCard.locator('.ny-bar > i').evaluate((el) => {
        return el.getBoundingClientRect().width;
      });
      expect(barWidth).toBeGreaterThan(5);
    }).toPass({ timeout: 5000 });

    // Create an unlinked expense transaction, then link it to Jago Dana Cepat via Edit modal
    const unlinkedRes = await page.request.post('/api/transactions', {
      data: {
        date: today,
        amount: 3_820_100, // Rp 38.201
        type: 'expense',
        description: 'Bayar Jago',
        loanId: null,
      },
    });
    expect(unlinkedRes.ok()).toBeTruthy();

    await page.goto('/transactions');
    await page.waitForLoadState('networkidle');

    // Verify Bayar Kredivo retains its linked loan (Tunai) when reopened in Edit modal
    const bayarKredivoRow = page.locator('tr', { hasText: 'Bayar Kredivo' });
    await expect(bayarKredivoRow).toBeVisible();
    await bayarKredivoRow.getByRole('button', { name: 'Edit transaction' }).click();
    const kredivoEditDialog = page.getByRole('dialog');
    await expect(kredivoEditDialog.getByRole('heading', { name: 'Edit Transaction' })).toBeVisible();
    const kredivoLoanCombo = kredivoEditDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Counts toward a loan/ }) })
      .getByRole('combobox');
    await expect(kredivoLoanCombo).toContainText('Tunai');
    await kredivoEditDialog.getByRole('button', { name: 'Close modal' }).click();
    await expect(kredivoEditDialog).toBeHidden();

    const bayarJagoRow = page.locator('tr', { hasText: 'Bayar Jago' });
    await expect(bayarJagoRow).toBeVisible();
    await bayarJagoRow.getByRole('button', { name: 'Edit transaction' }).click();

    const editDialog = page.getByRole('dialog');
    await expect(editDialog.getByRole('heading', { name: 'Edit Transaction' })).toBeVisible();

    const editLoanCombo = editDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Counts toward a loan/ }) })
      .getByRole('combobox');
    await editLoanCombo.click();
    await page.getByRole('option', { name: 'Jago Dana Cepat' }).click();

    let patchedBody: Record<string, unknown> | null = null;
    const patchTxPromise = page.waitForResponse((res) => {
      if (res.url().includes('/api/transactions/') && res.request().method() === 'PATCH') {
        patchedBody = res.request().postDataJSON() as Record<string, unknown>;
        return true;
      }
      return false;
    });

    await editDialog.getByRole('button', { name: 'Save Changes' }).click();
    const patchTxRes = await patchTxPromise;
    expect(patchTxRes.status()).toBe(200);
    expect(patchedBody).not.toBeNull();
    expect(patchedBody!.loanId).toBe(jagoLoan.id);
    await expect(editDialog).toBeHidden();

    await page.goto('/loans');
    await page.waitForLoadState('networkidle');

    const jagoCard = page.locator('div.ny-lift', {
      has: page.getByRole('heading', { name: 'Jago Dana Cepat', exact: true }),
    });
    await expect(jagoCard).toContainText(/229\.191/);
    await expect(jagoCard).toContainText('14.3% paid off');

    await expect(async () => {
      const barWidth = await jagoCard.locator('.ny-bar > i').evaluate((el) => {
        return el.getBoundingClientRect().width;
      });
      expect(barWidth).toBeGreaterThan(5);
    }).toPass({ timeout: 5000 });
  });

  test('renders Add Loan, Trash, and Edit Transaction modals inside 443x764 mobile viewport', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'v171-mobile@finsight.test', name: 'V171 Mobile Tester' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
    expect(resetRes.ok()).toBeTruthy();
    await page.request.patch('/api/settings', {
      data: { currency: 'IDR', theme: 'light', lastSeenVersion: '1.8.2', onboardingCompleted: true },
    });

    const today = new Date().toISOString().slice(0, 10);
    const txRes = await page.request.post('/api/transactions', {
      data: {
        date: today,
        amount: 5_000_000,
        type: 'expense',
        description: 'Mobile Edit Test Tx',
      },
    });
    expect(txRes.ok()).toBeTruthy();

    await page.setViewportSize({ width: 443, height: 764 });

    // BUG-4: Add Loan modal on /loans
    await page.goto('/loans');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Add Loan / Debt' }).click();
    const loanDialog = page.getByRole('dialog');
    await expect(loanDialog).toBeVisible();
    await expect(loanDialog.getByRole('heading', { name: 'Add Loan / Debt' })).toBeVisible();
    await expect(async () => {
      const loanBox = await loanDialog.boundingBox();
      expect(loanBox).not.toBeNull();
      expect(loanBox!.y).toBeGreaterThanOrEqual(0);
      expect(loanBox!.y + loanBox!.height).toBeLessThanOrEqual(765);
    }).toPass({ timeout: 3000 });
    await loanDialog.getByRole('button', { name: 'Close add loan modal' }).click();
    await expect(loanDialog).toBeHidden();

    // BUG-5: Trash modal on /transactions
    await page.goto('/transactions');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Trash' }).click();
    const trashDialog = page.getByRole('dialog');
    await expect(trashDialog).toBeVisible();
    await expect(trashDialog.getByRole('heading', { name: 'Deleted Transactions (Trash)' })).toBeVisible();
    await expect(async () => {
      const trashBox = await trashDialog.boundingBox();
      expect(trashBox).not.toBeNull();
      expect(trashBox!.y).toBeGreaterThanOrEqual(0);
      expect(trashBox!.y + trashBox!.height).toBeLessThanOrEqual(765);
    }).toPass({ timeout: 3000 });
    await trashDialog.getByRole('button', { name: 'Close' }).click();
    await expect(trashDialog).toBeHidden();

    // BUG-7: Edit Transaction modal on /transactions
    await page.locator('button[aria-label="Edit transaction"]:visible').first().click();
    const editDialog = page.getByRole('dialog');
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByRole('heading', { name: 'Edit Transaction' })).toBeVisible();
    await expect(async () => {
      const editBox = await editDialog.boundingBox();
      expect(editBox).not.toBeNull();
      expect(editBox!.y).toBeGreaterThanOrEqual(0);
      expect(editBox!.y + editBox!.height).toBeLessThanOrEqual(765);
    }).toPass({ timeout: 3000 });
  });

  test('updates paid-off percentage bar to 50% on partial payment when Starting Loan Amount < initial balance and supports editing a loan (v1.7.2)', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'v172-partial-loan@finsight.test', name: 'V172 Loan Tester' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
    expect(resetRes.ok()).toBeTruthy();

    await page.request.patch('/api/settings', {
      data: { currency: 'IDR', theme: 'light', lastSeenVersion: '1.8.2', onboardingCompleted: true },
    });

    const accRes = await page.request.post('/api/accounts', {
      data: {
        name: 'Gopay',
        type: 'cash',
        balance: 500_000_000, // Rp 5.000.000
        currency: 'IDR',
      },
    });
    expect(accRes.ok()).toBeTruthy();

    const today = new Date().toISOString().slice(0, 10);
    // Starting Loan Amount Rp 500.000 (50_000_000), Amount Left to Pay Rp 1.000.000 (100_000_000)
    const loanRes = await page.request.post('/api/loans', {
      data: {
        name: 'Testing',
        lender: 'Gopay',
        loanType: 'personal',
        originalPrincipal: 50_000_000,
        currentBalance: 100_000_000,
        apr: 0,
        minimumPayment: 50_000_000,
        dueDay: 15,
        termMonths: 2,
        startDate: today,
      },
    });
    expect(loanRes.ok()).toBeTruthy();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/loans');
    await page.waitForLoadState('networkidle');

    // Regression: verify Plus Jakarta Sans loads and remains immune to next/font variable class hash mismatches (v1.7.3)
    const fontCheck = await page.evaluate(() => {
      const initialFont = getComputedStyle(document.body).fontFamily;
      const root = document.documentElement;
      const originalClassName = root.className;
      root.className = originalClassName.replace(/__variable_[^\s]+/g, '').trim();
      const missingVarValue = getComputedStyle(root).getPropertyValue('--font-jakarta').trim();
      const fallbackFont = getComputedStyle(document.body).fontFamily;
      root.className = originalClassName;
      return { initialFont, missingVarValue, fallbackFont };
    });
    expect(fontCheck.initialFont).toContain('Plus Jakarta Sans');
    expect(fontCheck.missingVarValue).toBe('');
    expect(fontCheck.fallbackFont).toContain('Plus Jakarta Sans');

    const testingCard = page.locator('div.ny-lift', {
      has: page.getByRole('heading', { name: 'Testing', exact: true }),
    });
    await expect(testingCard).toBeVisible();
    await expect(testingCard).toContainText(/1\.000\.000/);
    await expect(testingCard).toContainText('0% paid off');

    // Pay 50% (Rp 500.000) via Add Transaction modal
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    let txDialog = page.getByRole('dialog');
    await expect(txDialog).toBeVisible();

    await txDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Amount/ }) })
      .locator('input')
      .fill('500000');
    await txDialog.getByPlaceholder(/Trader Joes/i).fill('First 50% Testing payment');

    await txDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Account$/ }) })
      .getByRole('combobox')
      .click();
    await page.getByRole('option', { name: /Gopay/ }).click();

    await txDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Counts toward a loan/ }) })
      .getByRole('combobox')
      .click();
    await page.getByRole('option', { name: 'Testing' }).click();

    const firstTxPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/transactions') && res.request().method() === 'POST'
    );
    await txDialog.getByRole('button', { name: 'Add Transaction' }).click();
    expect((await firstTxPromise).status()).toBe(201);
    await expect(txDialog).toBeHidden();

    await expect(testingCard).toContainText(/500\.000/);
    await expect(testingCard).toContainText('50% paid off');

    await expect(async () => {
      const ratio = await testingCard.evaluate((card) => {
        const track = card.querySelector('.ny-bar');
        const fill = card.querySelector('.ny-bar > i');
        if (!track || !fill) return 0;
        const trackW = track.getBoundingClientRect().width;
        const fillW = fill.getBoundingClientRect().width;
        return trackW > 0 ? fillW / trackW : 0;
      });
      expect(ratio).toBeGreaterThan(0.4);
      expect(ratio).toBeLessThan(0.6);
    }).toPass({ timeout: 5000 });

    // Pay remaining 50% (Rp 500.000) -> 100% paid off
    await page.getByRole('button', { name: 'Add Transaction' }).first().click();
    txDialog = page.getByRole('dialog');
    await expect(txDialog).toBeVisible();

    await txDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Amount/ }) })
      .locator('input')
      .fill('500000');
    await txDialog.getByPlaceholder(/Trader Joes/i).fill('Final 50% Testing payment');

    await txDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Account$/ }) })
      .getByRole('combobox')
      .click();
    await page.getByRole('option', { name: /Gopay/ }).click();

    await txDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Counts toward a loan/ }) })
      .getByRole('combobox')
      .click();
    await page.getByRole('option', { name: 'Testing' }).click();

    const secondTxPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/transactions') && res.request().method() === 'POST'
    );
    await txDialog.getByRole('button', { name: 'Add Transaction' }).click();
    expect((await secondTxPromise).status()).toBe(201);
    await expect(txDialog).toBeHidden();

    await expect(testingCard).toContainText('Rp 0');
    await expect(testingCard).toContainText('100% paid off');

    await expect(async () => {
      const ratio = await testingCard.evaluate((card) => {
        const track = card.querySelector('.ny-bar');
        const fill = card.querySelector('.ny-bar > i');
        if (!track || !fill) return 0;
        const trackW = track.getBoundingClientRect().width;
        const fillW = fill.getBoundingClientRect().width;
        return trackW > 0 ? fillW / trackW : 0;
      });
      expect(ratio).toBeGreaterThan(0.95);
    }).toPass({ timeout: 5000 });

    // Verify Edit Loan modal works and persists updated Starting Loan Amount & Lender
    await testingCard.locator('button[aria-label="Edit Testing"]').click();
    const editLoanDialog = page.getByRole('dialog');
    await expect(editLoanDialog).toBeVisible();
    await expect(editLoanDialog.getByRole('heading', { name: 'Edit Loan / Debt' })).toBeVisible();

    const startingAmountInput = editLoanDialog
      .locator('div.flex-col', { has: page.locator('label', { hasText: /^Starting Loan Amount/ }) })
      .locator('input');
    await expect(startingAmountInput).toHaveValue('500.000');

    await editLoanDialog.getByPlaceholder('e.g., Chase Auto').fill('Gopay Verified');
    await startingAmountInput.fill('1000000');

    let patchedLoanBody: Record<string, unknown> | null = null;
    const patchLoanPromise = page.waitForResponse((res) => {
      if (res.url().includes('/api/loans/') && res.request().method() === 'PATCH') {
        patchedLoanBody = res.request().postDataJSON() as Record<string, unknown>;
        return true;
      }
      return false;
    });

    await editLoanDialog.getByRole('button', { name: 'Update Loan' }).click();
    const patchLoanRes = await patchLoanPromise;
    expect(patchLoanRes.status()).toBe(200);
    expect(patchedLoanBody).not.toBeNull();
    expect(patchedLoanBody!.lender).toBe('Gopay Verified');
    expect(patchedLoanBody!.originalPrincipal).toBe(100_000_000);
    expect(patchedLoanBody!.currentBalance).toBe(0);

    await expect(editLoanDialog).toBeHidden();
    await expect(testingCard).toContainText('Gopay Verified');
    await expect(testingCard).toContainText('100% paid off');

    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(testingCard).toContainText('Gopay Verified');
  });
});
