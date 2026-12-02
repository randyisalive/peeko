import { expect, test } from '@playwright/test';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test.describe('Phase 9 — Update Notice, About & Support, User Bug Reporting & Admin Inbox', () => {
  test('shows and dismisses update notice, displays About & Support, submits bug report with screenshot, enforces 403 for non-admins, and lets admin triage on /admin/bugs', async ({
    browser,
  }) => {
    const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || '3100'}`;
    const userCtx = await browser.newContext({ baseURL });
    const adminCtx = await browser.newContext({ baseURL });

    try {
      // Standard user signs in and has unseen release version
      const userLogin = await userCtx.request.post('/api/auth/test-login', {
        data: { email: 'reporter-e2e@finsight.test', name: 'Reporter User' },
      });
      expect(userLogin.ok()).toBeTruthy();
      await userCtx.request.patch('/api/settings', { data: { lastSeenVersion: '' } });

      // Non-admin must get 403 on admin endpoint
      const forbiddenRes = await userCtx.request.get('/api/admin/bug-reports');
      expect(forbiddenRes.status()).toBe(403);

      const userPage = await userCtx.newPage();
      await userPage.goto('/');
      const notice = userPage.getByTestId('update-notice-banner');
      await expect(notice).toBeVisible();
      await notice.getByRole('button', { name: 'Dismiss' }).click();
      await expect(notice).toBeHidden();

      // Reload confirms dismissal persisted
      await userPage.reload();
      await expect(userPage.getByTestId('update-notice-banner')).toHaveCount(0);

      // About NabungYuk & Support in /settings
      await userPage.goto('/settings');
      await expect(userPage.getByText('About NabungYuk & Support')).toBeVisible();
      await expect(userPage.getByText('Version v1.7.3')).toBeVisible();
      const mailtoLink = userPage.locator('a[href^="mailto:"]');
      await expect(mailtoLink).toBeVisible();
      await expect(mailtoLink).toHaveAttribute('href', /^mailto:.+@.+/);

      // Open Report a Bug modal and submit with screenshot
      const bugTitle = `Mobile spacing glitch ${Date.now()}`;
      await userPage.getByRole('button', { name: 'Report a Bug' }).click();
      await userPage.getByPlaceholder(/Chart overlaps label/i).fill(bugTitle);
      await userPage
        .getByPlaceholder(/Describe what you expected/i)
        .fill('Observed card border slightly tight on 360px phone.');
      await userPage.locator('input[type="file"]').last().setInputFiles({
        name: 'glitch.png',
        mimeType: 'image/png',
        buffer: TINY_PNG,
      });
      await userPage.getByRole('button', { name: 'Submit Bug Report' }).click();
      await expect(userPage.getByText(/Bug report sent/i)).toBeVisible();
      await expect(userPage.getByText(bugTitle)).toBeVisible();

      // Non-admin UI guard on /admin/bugs
      await userPage.goto('/admin/bugs');
      await expect(userPage.getByText('Admin Access Required')).toBeVisible();

      // Admin user reviews the submitted bug report on /admin/bugs
      const adminLogin = await adminCtx.request.post('/api/auth/test-login', {
        data: { email: 'admin-e2e@finsight.test', name: 'Admin Reviewer' },
      });
      expect(adminLogin.ok()).toBeTruthy();

      const adminPage = await adminCtx.newPage();
      for (const vp of [
        { width: 360, height: 800 },
        { width: 412, height: 915 },
      ]) {
        await adminPage.setViewportSize(vp);
        for (const mode of ['light', 'dark'] as const) {
          await adminPage.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
          await adminPage.goto('/admin/bugs');
          await expect(adminPage.getByText('Admin Feedback & Insights Inbox')).toBeVisible();
          const overflow = await adminPage.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth
          );
          expect(overflow, `/admin/bugs overflow at ${vp.width}px in ${mode}`).toBe(false);
        }
      }

      await adminPage.setViewportSize({ width: 1280, height: 800 });
      await adminPage.goto('/admin/bugs');
      const reportHeading = adminPage.getByRole('heading', {
        name: bugTitle,
      });
      await expect(reportHeading).toBeVisible();
      await expect(adminPage.getByText(/reporter-e2e@finsight\.test/).first()).toBeVisible();

      // Preview uploaded screenshot
      await adminPage.getByRole('button', { name: /Preview Screenshot/i }).first().click();
      await expect(adminPage.getByRole('heading', { name: /Screenshot:/ })).toBeVisible();
      await adminPage.getByRole('button', { name: 'Close screenshot preview' }).click();

      // Update status and admin notes
      const noteBox = adminPage
        .getByPlaceholder(/Add triage notes/i)
        .first();
      await noteBox.fill('Fixed padding on mobile container.');
      await adminPage.getByRole('button', { name: 'Save Changes' }).first().click();
      await expect(adminPage.getByText('Saved update')).toBeVisible();
    } finally {
      await userCtx.close();
      await adminCtx.close();
    }
  });
});
