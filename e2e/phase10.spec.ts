import { expect, test } from '@playwright/test';

test.describe('Phase 10 — Feature Requests, Admin Insights & AI Agent Export', () => {
  test('lets users submit feature requests, enforces 403 for non-admins, provides insights & triage in /admin/bugs, and exports AI-ready Markdown/JSON', async ({
    browser,
  }) => {
    const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || '3100'}`;
    const userCtx = await browser.newContext({ baseURL });
    const adminCtx = await browser.newContext({ baseURL });

    try {
      const userLogin = await userCtx.request.post('/api/auth/test-login', {
        data: { email: 'requester-e2e@finsight.test', name: 'Feature Requester' },
      });
      expect(userLogin.ok()).toBeTruthy();

      // Non-admin must receive 403 on admin feature-request and export endpoints
      expect((await userCtx.request.get('/api/admin/feature-requests')).status()).toBe(403);
      expect((await userCtx.request.get('/api/admin/feedback/export')).status()).toBe(403);

      const featureTitle = `Automatic shared bill splitting ${Date.now()}`;
      const featureNote = `Targeted for next release ${Date.now()}.`;

      const userPage = await userCtx.newPage();
      await userPage.goto('/settings');
      await userPage.getByRole('button', { name: 'Request a Feature' }).click();
      await expect(userPage.getByRole('heading', { name: 'Request a Feature' })).toBeVisible();

      await userPage.getByPlaceholder(/Split shared expenses/i).fill(featureTitle);
      await userPage
        .getByPlaceholder(/Describe how you'd use this/i)
        .fill('Split internet and rent 50/50 automatically when logged on checking account.');
      await userPage.getByRole('button', { name: 'Submit Feature Request' }).click();

      await expect(userPage.getByText(/Feature request saved/i)).toBeVisible();
      await expect(userPage.getByText(featureTitle)).toBeVisible();
      await userPage.getByRole('button', { name: 'Close feature request modal' }).click();

      // Mobile overflow check on Request a Feature modal & /admin/bugs
      const adminLogin = await adminCtx.request.post('/api/auth/test-login', {
        data: { email: 'admin-e2e@finsight.test', name: 'Admin Reviewer' },
      });
      expect(adminLogin.ok()).toBeTruthy();

      const adminPage = await adminCtx.newPage();
      await adminPage.goto('/admin/bugs');
      await expect(adminPage.getByText('Admin Feedback & Insights Inbox')).toBeVisible();

      // Switch to Feature Requests tab and verify insights + submitted card
      await adminPage.getByRole('button', { name: /Feature Requests/i }).click();
      await expect(adminPage.getByText('Top Requested Areas')).toBeVisible();
      await expect(adminPage.getByRole('heading', { name: featureTitle })).toBeVisible();

      for (const vp of [
        { width: 360, height: 800 },
        { width: 412, height: 915 },
      ]) {
        await adminPage.setViewportSize(vp);
        for (const mode of ['light', 'dark'] as const) {
          await adminPage.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
          await adminPage.reload();
          await adminPage.getByRole('button', { name: /Feature Requests/i }).click();
          const overflow = await adminPage.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth
          );
          expect(overflow, `Feature Requests tab overflow at ${vp.width}px in ${mode}`).toBe(
            false
          );
        }
      }

      await adminPage.setViewportSize({ width: 1280, height: 800 });
      await adminPage.goto('/admin/bugs');
      await adminPage.getByRole('button', { name: /Feature Requests/i }).click();
      const notesBox = adminPage.getByPlaceholder(/Add roadmap notes/i).first();
      await notesBox.fill(featureNote);
      await adminPage.getByRole('button', { name: 'Save Changes' }).first().click();
      await expect(adminPage.getByText('Saved feature update')).toBeVisible();

      // Verify AI-ready Markdown & JSON exports via admin context
      const mdRes = await adminCtx.request.get('/api/admin/feedback/export?type=all&format=md');
      expect(mdRes.ok()).toBeTruthy();
      expect(mdRes.headers()['content-type']).toContain('text/markdown');
      const mdText = await mdRes.text();
      expect(mdText).toContain('# Peeko Feedback & Issue Triage Export (AI-Ready)');
      expect(mdText).toContain(featureTitle);
      expect(mdText).toContain(featureNote);

      const jsonRes = await adminCtx.request.get(
        '/api/admin/feedback/export?type=features&format=json&download=1'
      );
      expect(jsonRes.ok()).toBeTruthy();
      expect(jsonRes.headers()['content-disposition']).toContain('attachment; filename=');
      const exportPayload = (await jsonRes.json()) as {
        summary: { featureCount: number };
        featureRequests: Array<{ title: string }>;
      };
      expect(exportPayload.summary.featureCount).toBeGreaterThanOrEqual(1);
      expect(exportPayload.featureRequests.some((r) => r.title === featureTitle)).toBe(true);
    } finally {
      await userCtx.close();
      await adminCtx.close();
    }
  });
});
