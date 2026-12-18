import { expect, test } from '@playwright/test';

test.describe('v1.9.4 Planned Monthly Income & Monthly Plan', () => {
  test('plans salary from day 1, supports Monthly Plan buffers, income recognition modes, and mobile layout', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/auth/test-login', {
      data: { email: 'e2e-plan-v194@finsight.test', name: 'E2E Plan User' },
    });
    expect(loginRes.ok()).toBeTruthy();

    const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
    expect(resetRes.ok()).toBeTruthy();

    await page.request.patch('/api/settings', {
      data: {
        currency: 'USD',
        theme: 'light',
        incomeRecognitionMode: 'planned',
        incomeSurplusBehavior: 'savings',
        onboardingCompleted: true,
        lastSeenVersion: '1.9.4',
      },
    });

    // Create a checking account with $500 balance
    const accRes = await page.request.post('/api/accounts', {
      data: { name: 'Main Checking', type: 'checking', balance: 50_000, currency: 'USD', isLiquid: true },
    });
    expect(accRes.ok()).toBeTruthy();
    const { account } = (await accRes.json()) as { account: { id: number } };

    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const paydayDay = Math.min(daysInMonth, Math.max(25, now.getDate() + 1 <= daysInMonth ? now.getDate() + 1 : daysInMonth));
    const paydayStr = `${ym}-${String(paydayDay).padStart(2, '0')}`;
    const billStr = `${ym}-${String(Math.max(1, paydayDay - 2)).padStart(2, '0')}`;

    // Add scheduled monthly salary ($5,000) and fixed rent bill ($1,500)
    const salaryRes = await page.request.post('/api/recurring', {
      data: {
        name: 'Tech Salary',
        amount: 500_000,
        type: 'income',
        frequency: 'monthly',
        dayOfMonth: paydayDay,
        nextDueDate: paydayStr,
        accountId: account.id,
        autoPost: false,
        isPrimaryIncome: true,
      },
    });
    expect(salaryRes.ok()).toBeTruthy();

    const billRes = await page.request.post('/api/recurring', {
      data: {
        name: 'Apartment Rent',
        amount: 150_000,
        type: 'expense',
        frequency: 'monthly',
        dayOfMonth: Math.max(1, paydayDay - 2),
        nextDueDate: billStr,
        accountId: account.id,
        autoPost: false,
      },
    });
    expect(billRes.ok()).toBeTruthy();

    // Add a small unplanned side income ($200) — must not erase $5,000 pending salary
    const sideRes = await page.request.post('/api/transactions', {
      data: {
        date: `${ym}-02`,
        amount: 20_000,
        type: 'income',
        description: 'Quick Freelance Gig',
        accountId: account.id,
      },
    });
    expect(sideRes.ok()).toBeTruthy();

    // Dashboard should show Expected $5,000.00, Received $200.00, Pending $5,000.00, Max spending $3,500.00
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.getByText('Monthly Overview')).toBeVisible();
    await expect(page.getByText('Max spending:')).toBeVisible();
    await expect(page.getByText('$3,500.00').first()).toBeVisible();
    await expect(page.getByText('Projected Left Over')).toBeVisible();
    await expect(page.getByText('Pending:').first()).toBeVisible();

    // Navigate to Monthly Plan (/plan) and save a $500 buffer
    await page.goto('/plan');
    await expect(page.getByRole('heading', { name: 'Monthly Plan' })).toBeVisible();
    await expect(page.getByText('Tech Salary').first()).toBeVisible();
    await expect(page.getByText('Apartment Rent').first()).toBeVisible();

    const bufferInput = page.locator('input[type="text"], input[inputmode="decimal"]').nth(1);
    await bufferInput.fill('500');
    await page.getByRole('button', { name: 'Save Plan' }).click();
    await expect(page.getByText(/Monthly plan for .* saved\./)).toBeVisible();
    // Max spending drops from $3,500.00 to $3,000.00
    await expect(page.getByText('$3,000.00').first()).toBeVisible();

    // Cash Loan Simulator: simulate a $1,000 cash loan and apply it to the plan
    await page.getByLabel('Cash loan principal').fill('1000');
    await expect(page.getByText('This loan fits your monthly plan.')).toBeVisible();
    await expect(page.getByText('$1,000.00').first()).toBeVisible();
    const netCashBefore = await page.request.get(`/api/plan?month=${ym}`);
    const planBefore = (await netCashBefore.json()) as {
      monthlyPlan: { income: { recognized: number } };
    };
    expect(planBefore.monthlyPlan.income.recognized).toBe(500_000);

    await page.getByRole('button', { name: 'Apply to Plan' }).click();
    await expect(page.getByText(/Applied .* cash loan installment to your/)).toBeVisible();
    const planAfterRes = await page.request.get(`/api/plan?month=${ym}`);
    const planAfter = (await planAfterRes.json()) as {
      monthlyPlan: {
        income: { recognized: number; expected: number };
        planConfig: { plannedLoanInstallmentMinor: number };
        commitments: { loansTotal: number };
      };
    };
    expect(planAfter.monthlyPlan.income.recognized).toBe(500_000);
    expect(planAfter.monthlyPlan.income.expected).toBe(500_000);
    expect(planAfter.monthlyPlan.planConfig.plannedLoanInstallmentMinor).toBeGreaterThan(0);
    expect(planAfter.monthlyPlan.commitments.loansTotal).toBe(
      planAfter.monthlyPlan.planConfig.plannedLoanInstallmentMinor
    );
    await expect(page.getByText(/In .* plan:/)).toBeVisible();

    // Mobile responsive check in light & dark mode
    await page.setViewportSize({ width: 375, height: 812 });
    for (const mode of ['light', 'dark'] as const) {
      await page.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
      await page.goto('/plan');
      await expect(page.getByRole('heading', { name: 'Monthly Plan' })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `/plan horizontal overflow in ${mode}`).toBe(false);
    }

    // Switch to Received Only mode in Settings
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings');
    await page.getByRole('radio', { name: 'Received Only' }).click();
    await page.getByRole('button', { name: 'Save Settings' }).first().click();
    await expect(page.getByText('Settings saved.')).toBeVisible();

    await page.goto('/');
    await expect(page.getByText(/Received Only mode/)).toBeVisible();
  });
});
