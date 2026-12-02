import { expect, test } from '@playwright/test';

test.describe('v1.8.1 No-Login Demo Account Mode', () => {
  test('Try Demo signs in without Google OAuth, isolates data, blocks admin access, resets data, and exits cleanly', async ({
    browser,
  }) => {
    const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || '3100'}`;
    const ctx1 = await browser.newContext({ baseURL });
    const ctx2 = await browser.newContext({ baseURL });

    try {
      const page = await ctx1.newPage();
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/login');

      const tryDemoBtn = page.getByRole('button', { name: /Try Demo Account/i });
      await expect(tryDemoBtn).toBeVisible();
      await tryDemoBtn.click();

      // Redirects to / and renders populated sample overview + Demo banner
      await page.waitForURL((url) => url.pathname === '/', { timeout: 20_000 });
      await expect(page.getByRole('heading', { name: 'Monthly Overview' })).toBeVisible({
        timeout: 15_000,
      });
      const banner = page.getByTestId('demo-mode-banner');
      await expect(banner).toBeVisible();
      await expect(banner).toContainText('Demo Mode');
      await expect(page.locator('aside').first().getByText('Demo', { exact: true })).toBeVisible();

      // Verify /api/auth/me reports isDemo=true, isAdmin=false, and /api/admin/* returns 403
      const meRes = await ctx1.request.get('/api/auth/me');
      expect(meRes.status()).toBe(200);
      const meJson = (await meRes.json()) as {
        user: { id: string; email: string; isAdmin: boolean; isDemo: boolean };
      };
      expect(meJson.user.isDemo).toBe(true);
      expect(meJson.user.isAdmin).toBe(false);
      expect(meJson.user.email).toMatch(/@peeko\.demo$/);

      const adminRes = await ctx1.request.get('/api/admin/bug-reports');
      expect(adminRes.status()).toBe(403);

      // Demo user can create a custom transaction
      const uniqueDesc = `Demo Espresso ${Date.now()}`;
      const today = new Date().toISOString().slice(0, 10);
      const createTxRes = await ctx1.request.post('/api/transactions', {
        data: {
          date: today,
          amount: 450,
          type: 'expense',
          description: uniqueDesc,
        },
      });
      expect(createTxRes.status()).toBe(201);

      // Second visitor gets a separate isolated demo account
      const page2 = await ctx2.newPage();
      const demo2Res = await ctx2.request.post('/api/auth/demo');
      expect(demo2Res.status()).toBe(200);
      const demo2Json = (await demo2Res.json()) as { user: { id: string } };
      expect(demo2Json.user.id).not.toBe(meJson.user.id);

      const txList2Res = await ctx2.request.get('/api/transactions');
      expect(txList2Res.status()).toBe(200);
      const txList2 = (await txList2Res.json()) as {
        transactions: Array<{ description: string }>;
      };
      expect(txList2.transactions.some((t) => t.description === uniqueDesc)).toBe(false);
      await page2.close();

      // Reset Demo Data restores starter dataset and clears the custom transaction
      await page.goto('/transactions');
      await expect(page.getByText(uniqueDesc).filter({ visible: true }).first()).toBeVisible({
        timeout: 15_000,
      });

      const resetPromise = page.waitForResponse(
        (res) => res.url().endsWith('/api/seed') && res.request().method() === 'POST'
      );
      await page.getByRole('button', { name: 'Reset Demo Data' }).click();
      expect((await resetPromise).status()).toBe(200);

      await expect(page.getByText(uniqueDesc)).toHaveCount(0, { timeout: 15_000 });
      await expect(page.locator('table')).not.toContainText('No transactions match');

      // Mobile 443x764 light & dark overflow check with Demo banner visible
      await page.setViewportSize({ width: 443, height: 764 });
      for (const theme of ['light', 'dark'] as const) {
        await ctx1.request.patch('/api/settings', { data: { theme } });
        await page.evaluate((t) => {
          localStorage.setItem('finance_theme', t);
          document.documentElement.classList.toggle('dark', t === 'dark');
        }, theme);
        await page.reload();
        await expect(page.getByTestId('demo-mode-banner')).toBeVisible({ timeout: 15_000 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflow).toBeLessThanOrEqual(1);
      }

      // Exit Demo / Sign In signs out back to /login and invalidates session
      await page.getByRole('button', { name: 'Exit Demo / Sign In' }).click();
      await page.waitForURL((url) => url.pathname === '/login', { timeout: 15_000 });

      const afterExitMe = await ctx1.request.get('/api/auth/me');
      expect(afterExitMe.status()).toBe(401);
    } finally {
      await ctx1.close();
      await ctx2.close();
    }
  });
});
