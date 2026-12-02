import { expect, test } from '@playwright/test';

test.describe('Authentication, Multi-Tenant Isolation & Sign Out', () => {
  test('gates unauthenticated traffic to /login and 401s on APIs cleanly across light/dark mobile', async ({
    page,
  }) => {
    const apiRes = await page.request.get('/api/transactions');
    expect(apiRes.status()).toBe(401);

    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Sign in to Peeko' })).toBeVisible();
    await expect(page.locator('aside')).toHaveCount(0);
    await expect(page.locator('header')).toHaveCount(0);

    const googleBtn = page.getByRole('link', { name: 'Continue with Google' });
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toHaveAttribute('href', '/api/auth/google');

    for (const vp of [
      { width: 360, height: 800 },
      { width: 412, height: 915 },
    ]) {
      await page.setViewportSize(vp);
      for (const mode of ['light', 'dark'] as const) {
        await page.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
        await page.goto('/login');
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(hasOverflow, `/login overflow at ${vp.width}px in ${mode}`).toBe(false);
      }
    }
  });

  test('isolates all user data between User A and User B and invalidates session on Sign Out', async ({
    browser,
  }) => {
    const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || '3100'}`;
    const ctxA = await browser.newContext({ baseURL });
    const ctxB = await browser.newContext({ baseURL });

    try {
      // User A signs in and creates private records
      const loginA = await ctxA.request.post('/api/auth/test-login', {
        data: { email: 'alice-isolation@finsight.test', name: 'Alice Test' },
      });
      expect(loginA.ok()).toBeTruthy();
      expect(
        (await ctxA.request.post('/api/seed', { data: { action: 'reset' } })).ok()
      ).toBeTruthy();

      const accRes = await ctxA.request.post('/api/accounts', {
        data: { name: 'Alice Secret Vault', type: 'checking', balance: 500_000, currency: 'USD' },
      });
      expect(accRes.ok()).toBeTruthy();
      const { account: aliceAccount } = (await accRes.json()) as {
        account: { id: number; name: string };
      };

      const today = new Date().toISOString().slice(0, 10);
      const txRes = await ctxA.request.post('/api/transactions', {
        data: {
          date: today,
          amount: 12_345,
          type: 'expense',
          description: 'Alice Secret Espresso',
          accountId: aliceAccount.id,
        },
      });
      expect(txRes.ok()).toBeTruthy();
      const { transaction: aliceTx } = (await txRes.json()) as {
        transaction: { id: number; description: string };
      };

      const pageA = await ctxA.newPage();
      await pageA.goto('/transactions');
      await expect(
        pageA.getByText('Alice Secret Espresso').filter({ visible: true })
      ).toBeVisible();

      // Verify Settings shows Alice's Account & Session without mobile overflow
      for (const mode of ['light', 'dark'] as const) {
        await pageA.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
        await pageA.setViewportSize({ width: 375, height: 812 });
        await pageA.goto('/settings');
        await expect(pageA.getByRole('main').getByText('alice-isolation@finsight.test')).toBeVisible();
        const overflow = await pageA.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Settings account card overflow in ${mode}`).toBe(false);
      }

      // User B signs in and attempts to read/mutate User A's resources
      const loginB = await ctxB.request.post('/api/auth/test-login', {
        data: { email: 'bob-isolation@finsight.test', name: 'Bob Test' },
      });
      expect(loginB.ok()).toBeTruthy();
      expect(
        (await ctxB.request.post('/api/seed', { data: { action: 'reset' } })).ok()
      ).toBeTruthy();

      const bobAccs = (await (
        await ctxB.request.get('/api/accounts?profileId=all')
      ).json()) as { accounts: Array<{ id: number; name: string }> };
      expect(bobAccs.accounts.some((a) => a.name === 'Alice Secret Vault')).toBe(false);

      const bobTxs = (await (
        await ctxB.request.get('/api/transactions?profileId=all')
      ).json()) as { transactions: Array<{ id: number; description: string }> };
      expect(bobTxs.transactions.some((t) => t.description === 'Alice Secret Espresso')).toBe(false);

      expect((await ctxB.request.get(`/api/transactions/${aliceTx.id}`)).status()).toBe(404);
      expect(
        (
          await ctxB.request.patch(`/api/transactions/${aliceTx.id}`, {
            data: { description: 'Hijacked' },
          })
        ).status()
      ).toBe(404);
      expect((await ctxB.request.delete(`/api/transactions/${aliceTx.id}`)).status()).toBe(404);
      expect((await ctxB.request.delete(`/api/accounts/${aliceAccount.id}`)).status()).toBe(404);

      const pageB = await ctxB.newPage();
      await pageB.goto('/transactions');
      await expect(pageB.getByText('Alice Secret Espresso')).toHaveCount(0);

      // User A signs out -> session revoked + redirected to /login
      await pageA.setViewportSize({ width: 1280, height: 800 });
      await pageA.goto('/settings');
      await pageA.getByRole('main').getByRole('button', { name: 'Sign Out' }).click();
      await expect(pageA).toHaveURL(/\/login/);

      const afterSignOutApi = await ctxA.request.get('/api/transactions');
      expect(afterSignOutApi.status()).toBe(401);

      await pageA.goto('/');
      await expect(pageA).toHaveURL(/\/login/);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
