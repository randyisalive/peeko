# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: phase10.spec.ts >> Phase 10 — Feature Requests, Admin Insights & AI Agent Export >> lets users submit feature requests, enforces 403 for non-admins, provides insights & triage in /admin/bugs, and exports AI-ready Markdown/JSON
- Location: e2e/phase10.spec.ts:4:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Automatic shared bill splitting')
Expected: visible
Error: strict mode violation: getByText('Automatic shared bill splitting') resolved to 2 elements:
    1) <span class="font-semibold text-slate-900 dark:text-white">#2 Automatic shared bill splitting</span> aka getByText('#2 Automatic shared bill')
    2) <span class="font-semibold text-slate-900 dark:text-white">#1 Automatic shared bill splitting</span> aka getByText('#1 Automatic shared bill')

Call log:
  - Expect "toBeVisible" getByText('Automatic shared bill splitting') with timeout 5000ms
  - waiting for getByText('Automatic shared bill splitting')

```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | 
  3   | test.describe('Phase 10 — Feature Requests, Admin Insights & AI Agent Export', () => {
  4   |   test('lets users submit feature requests, enforces 403 for non-admins, provides insights & triage in /admin/bugs, and exports AI-ready Markdown/JSON', async ({
  5   |     browser,
  6   |   }) => {
  7   |     const baseURL = 'http://127.0.0.1:3100';
  8   |     const userCtx = await browser.newContext({ baseURL });
  9   |     const adminCtx = await browser.newContext({ baseURL });
  10  | 
  11  |     try {
  12  |       const userLogin = await userCtx.request.post('/api/auth/test-login', {
  13  |         data: { email: 'requester-e2e@finsight.test', name: 'Feature Requester' },
  14  |       });
  15  |       expect(userLogin.ok()).toBeTruthy();
  16  | 
  17  |       // Non-admin must receive 403 on admin feature-request and export endpoints
  18  |       expect((await userCtx.request.get('/api/admin/feature-requests')).status()).toBe(403);
  19  |       expect((await userCtx.request.get('/api/admin/feedback/export')).status()).toBe(403);
  20  | 
  21  |       const userPage = await userCtx.newPage();
  22  |       await userPage.goto('/settings');
  23  |       await userPage.getByRole('button', { name: 'Request a Feature' }).click();
  24  |       await expect(userPage.getByRole('heading', { name: 'Request a Feature' })).toBeVisible();
  25  | 
  26  |       await userPage
  27  |         .getByPlaceholder(/Split shared expenses/i)
  28  |         .fill('Automatic shared bill splitting');
  29  |       await userPage
  30  |         .getByPlaceholder(/Describe how you'd use this/i)
  31  |         .fill('Split internet and rent 50/50 automatically when logged on checking account.');
  32  |       await userPage.getByRole('button', { name: 'Submit Feature Request' }).click();
  33  | 
  34  |       await expect(userPage.getByText(/Feature request saved/i)).toBeVisible();
> 35  |       await expect(userPage.getByText('Automatic shared bill splitting')).toBeVisible();
      |                                                                           ^ Error: expect(locator).toBeVisible() failed
  36  |       await userPage.getByRole('button', { name: 'Close feature request modal' }).click();
  37  | 
  38  |       // Mobile overflow check on Request a Feature modal & /admin/bugs
  39  |       const adminLogin = await adminCtx.request.post('/api/auth/test-login', {
  40  |         data: { email: 'admin-e2e@finsight.test', name: 'Admin Reviewer' },
  41  |       });
  42  |       expect(adminLogin.ok()).toBeTruthy();
  43  | 
  44  |       const adminPage = await adminCtx.newPage();
  45  |       await adminPage.goto('/admin/bugs');
  46  |       await expect(adminPage.getByText('Admin Feedback & Insights Inbox')).toBeVisible();
  47  | 
  48  |       // Switch to Feature Requests tab and verify insights + submitted card
  49  |       await adminPage.getByRole('button', { name: /Feature Requests/i }).click();
  50  |       await expect(adminPage.getByText('Top Requested Areas')).toBeVisible();
  51  |       await expect(
  52  |         adminPage.getByRole('heading', { name: 'Automatic shared bill splitting' })
  53  |       ).toBeVisible();
  54  | 
  55  |       for (const vp of [
  56  |         { width: 360, height: 800 },
  57  |         { width: 412, height: 915 },
  58  |       ]) {
  59  |         await adminPage.setViewportSize(vp);
  60  |         for (const mode of ['light', 'dark'] as const) {
  61  |           await adminPage.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
  62  |           await adminPage.reload();
  63  |           await adminPage.getByRole('button', { name: /Feature Requests/i }).click();
  64  |           const overflow = await adminPage.evaluate(
  65  |             () => document.documentElement.scrollWidth > window.innerWidth
  66  |           );
  67  |           expect(overflow, `Feature Requests tab overflow at ${vp.width}px in ${mode}`).toBe(
  68  |             false
  69  |           );
  70  |         }
  71  |       }
  72  | 
  73  |       await adminPage.setViewportSize({ width: 1280, height: 800 });
  74  |       await adminPage.goto('/admin/bugs');
  75  |       await adminPage.getByRole('button', { name: /Feature Requests/i }).click();
  76  |       const notesBox = adminPage.getByPlaceholder(/Add roadmap notes/i).first();
  77  |       await notesBox.fill('Targeted for next release cycle.');
  78  |       await adminPage.getByRole('button', { name: 'Save Changes' }).first().click();
  79  |       await expect(adminPage.getByText('Saved feature update')).toBeVisible();
  80  | 
  81  |       // Verify AI-ready Markdown & JSON exports via admin context
  82  |       const mdRes = await adminCtx.request.get('/api/admin/feedback/export?type=all&format=md');
  83  |       expect(mdRes.ok()).toBeTruthy();
  84  |       expect(mdRes.headers()['content-type']).toContain('text/markdown');
  85  |       const mdText = await mdRes.text();
  86  |       expect(mdText).toContain('# FinSight Feedback & Issue Triage Export (AI-Ready)');
  87  |       expect(mdText).toContain('Automatic shared bill splitting');
  88  |       expect(mdText).toContain('Targeted for next release cycle.');
  89  | 
  90  |       const jsonRes = await adminCtx.request.get(
  91  |         '/api/admin/feedback/export?type=features&format=json&download=1'
  92  |       );
  93  |       expect(jsonRes.ok()).toBeTruthy();
  94  |       expect(jsonRes.headers()['content-disposition']).toContain('attachment; filename=');
  95  |       const exportPayload = (await jsonRes.json()) as {
  96  |         summary: { featureCount: number };
  97  |         featureRequests: Array<{ title: string }>;
  98  |       };
  99  |       expect(exportPayload.summary.featureCount).toBeGreaterThanOrEqual(1);
  100 |       expect(
  101 |         exportPayload.featureRequests.some((r) => r.title === 'Automatic shared bill splitting')
  102 |       ).toBe(true);
  103 |     } finally {
  104 |       await userCtx.close();
  105 |       await adminCtx.close();
  106 |     }
  107 |   });
  108 | });
  109 | 
```