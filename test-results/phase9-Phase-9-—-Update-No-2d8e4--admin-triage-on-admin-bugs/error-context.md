# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: phase9.spec.ts >> Phase 9 — Update Notice, About & Support, User Bug Reporting & Admin Inbox >> shows and dismisses update notice, displays About & Support, submits bug report with screenshot, enforces 403 for non-admins, and lets admin triage on /admin/bugs
- Location: e2e/phase9.spec.ts:9:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Mobile spacing glitch on Settings')
Expected: visible
Error: strict mode violation: getByText('Mobile spacing glitch on Settings') resolved to 2 elements:
    1) <span class="font-semibold text-slate-900 dark:text-white">#2 Mobile spacing glitch on Settings</span> aka getByText('#2 Mobile spacing glitch on')
    2) <span class="font-semibold text-slate-900 dark:text-white">#1 Mobile spacing glitch on Settings</span> aka getByText('#1 Mobile spacing glitch on')

Call log:
  - Expect "toBeVisible" getByText('Mobile spacing glitch on Settings') with timeout 5000ms
  - waiting for getByText('Mobile spacing glitch on Settings')

```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | 
  3   | const TINY_PNG = Buffer.from(
  4   |   'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  5   |   'base64'
  6   | );
  7   | 
  8   | test.describe('Phase 9 — Update Notice, About & Support, User Bug Reporting & Admin Inbox', () => {
  9   |   test('shows and dismisses update notice, displays About & Support, submits bug report with screenshot, enforces 403 for non-admins, and lets admin triage on /admin/bugs', async ({
  10  |     browser,
  11  |   }) => {
  12  |     const baseURL = 'http://127.0.0.1:3100';
  13  |     const userCtx = await browser.newContext({ baseURL });
  14  |     const adminCtx = await browser.newContext({ baseURL });
  15  | 
  16  |     try {
  17  |       // Standard user signs in and has unseen release version
  18  |       const userLogin = await userCtx.request.post('/api/auth/test-login', {
  19  |         data: { email: 'reporter-e2e@finsight.test', name: 'Reporter User' },
  20  |       });
  21  |       expect(userLogin.ok()).toBeTruthy();
  22  |       await userCtx.request.patch('/api/settings', { data: { lastSeenVersion: '' } });
  23  | 
  24  |       // Non-admin must get 403 on admin endpoint
  25  |       const forbiddenRes = await userCtx.request.get('/api/admin/bug-reports');
  26  |       expect(forbiddenRes.status()).toBe(403);
  27  | 
  28  |       const userPage = await userCtx.newPage();
  29  |       await userPage.goto('/');
  30  |       const notice = userPage.getByTestId('update-notice-banner');
  31  |       await expect(notice).toBeVisible();
  32  |       await notice.getByRole('button', { name: 'Dismiss' }).click();
  33  |       await expect(notice).toBeHidden();
  34  | 
  35  |       // Reload confirms dismissal persisted
  36  |       await userPage.reload();
  37  |       await expect(userPage.getByTestId('update-notice-banner')).toHaveCount(0);
  38  | 
  39  |       // About FinSight & Support in /settings
  40  |       await userPage.goto('/settings');
  41  |       await expect(userPage.getByText('About FinSight & Support')).toBeVisible();
  42  |       await expect(userPage.getByText('Version v1.6.0')).toBeVisible();
  43  |       const mailtoLink = userPage.locator('a[href^="mailto:"]');
  44  |       await expect(mailtoLink).toBeVisible();
  45  |       await expect(mailtoLink).toHaveAttribute('href', /^mailto:.+@.+/);
  46  | 
  47  |       // Open Report a Bug modal and submit with screenshot
  48  |       await userPage.getByRole('button', { name: 'Report a Bug' }).click();
  49  |       await userPage.getByPlaceholder(/Chart overlaps label/i).fill('Mobile spacing glitch on Settings');
  50  |       await userPage
  51  |         .getByPlaceholder(/Describe what you expected/i)
  52  |         .fill('Observed card border slightly tight on 360px phone.');
  53  |       await userPage.locator('input[type="file"]').last().setInputFiles({
  54  |         name: 'glitch.png',
  55  |         mimeType: 'image/png',
  56  |         buffer: TINY_PNG,
  57  |       });
  58  |       await userPage.getByRole('button', { name: 'Submit Bug Report' }).click();
  59  |       await expect(userPage.getByText(/Bug report sent/i)).toBeVisible();
> 60  |       await expect(userPage.getByText('Mobile spacing glitch on Settings')).toBeVisible();
      |                                                                             ^ Error: expect(locator).toBeVisible() failed
  61  | 
  62  |       // Non-admin UI guard on /admin/bugs
  63  |       await userPage.goto('/admin/bugs');
  64  |       await expect(userPage.getByText('Admin Access Required')).toBeVisible();
  65  | 
  66  |       // Admin user reviews the submitted bug report on /admin/bugs
  67  |       const adminLogin = await adminCtx.request.post('/api/auth/test-login', {
  68  |         data: { email: 'admin-e2e@finsight.test', name: 'Admin Reviewer' },
  69  |       });
  70  |       expect(adminLogin.ok()).toBeTruthy();
  71  | 
  72  |       const adminPage = await adminCtx.newPage();
  73  |       for (const vp of [
  74  |         { width: 360, height: 800 },
  75  |         { width: 412, height: 915 },
  76  |       ]) {
  77  |         await adminPage.setViewportSize(vp);
  78  |         for (const mode of ['light', 'dark'] as const) {
  79  |           await adminPage.addInitScript((m) => localStorage.setItem('finance_theme', m), mode);
  80  |           await adminPage.goto('/admin/bugs');
  81  |           await expect(adminPage.getByText('Admin Feedback & Insights Inbox')).toBeVisible();
  82  |           const overflow = await adminPage.evaluate(
  83  |             () => document.documentElement.scrollWidth > window.innerWidth
  84  |           );
  85  |           expect(overflow, `/admin/bugs overflow at ${vp.width}px in ${mode}`).toBe(false);
  86  |         }
  87  |       }
  88  | 
  89  |       await adminPage.setViewportSize({ width: 1280, height: 800 });
  90  |       await adminPage.goto('/admin/bugs');
  91  |       const reportHeading = adminPage.getByRole('heading', {
  92  |         name: 'Mobile spacing glitch on Settings',
  93  |       });
  94  |       await expect(reportHeading).toBeVisible();
  95  |       await expect(adminPage.getByText(/reporter-e2e@finsight\.test/)).toBeVisible();
  96  | 
  97  |       // Preview uploaded screenshot
  98  |       await adminPage.getByRole('button', { name: /Preview Screenshot/i }).first().click();
  99  |       await expect(adminPage.getByRole('heading', { name: /Screenshot:/ })).toBeVisible();
  100 |       await adminPage.getByRole('button', { name: 'Close screenshot preview' }).click();
  101 | 
  102 |       // Update status and admin notes
  103 |       const noteBox = adminPage
  104 |         .getByPlaceholder(/Add triage notes/i)
  105 |         .first();
  106 |       await noteBox.fill('Fixed padding on mobile container.');
  107 |       await adminPage.getByRole('button', { name: 'Save Changes' }).first().click();
  108 |       await expect(adminPage.getByText('Saved update')).toBeVisible();
  109 |     } finally {
  110 |       await userCtx.close();
  111 |       await adminCtx.close();
  112 |     }
  113 |   });
  114 | });
  115 | 
```