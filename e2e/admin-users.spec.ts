import { expect, test } from '@playwright/test';

test('admins can deactivate and reactivate an account from the users table', async ({
  browser, page, request,
}) => {
  const email = `member-${Date.now()}@finsight.test`;
  const member = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const secondSession = await browser.newContext({ baseURL: test.info().project.use.baseURL });

  try {
    const memberLogin = await member.request.post('/api/auth/test-login', {
      data: { email, name: 'Account Status Test' },
    });
    expect(memberLogin.ok()).toBeTruthy();
    const { user } = await memberLogin.json();
    const endpoint = `/api/admin/users/${user.id}`;
    expect((await secondSession.request.post('/api/auth/test-login', { data: { email } })).ok()).toBeTruthy();

    expect((await request.get('/api/admin/users')).status()).toBe(401);
    expect((await member.request.get('/api/admin/users')).status()).toBe(403);
    expect((await member.request.patch(endpoint, { data: { isActive: false } })).status()).toBe(403);

    const adminLogin = await page.request.post('/api/auth/test-login', {
      data: { email: 'admin-e2e@finsight.test', name: 'Admin Reviewer' },
    });
    expect(adminLogin.ok()).toBeTruthy();
    const { user: admin } = await adminLogin.json();
    expect((await page.request.patch(`/api/admin/users/${admin.id}`, { data: { isActive: false } })).status()).toBe(403);
    expect((await page.request.patch(endpoint, { data: { isActive: 'false' } })).status()).toBe(400);
    expect((await page.request.patch('/api/admin/users/missing-user', { data: { isActive: false } })).status()).toBe(404);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/admin/users');
    const table = page.getByRole('table', { name: 'Registered users' });
    const row = table.getByRole('row').filter({ hasText: email });
    await expect(row.getByText('Active', { exact: true })).toBeVisible();
    await expect(table.getByText('Your account')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

    await row.getByRole('button', { name: `Deactivate ${email}` }).click();
    await expect(row.getByText('Inactive', { exact: true })).toBeVisible();
    expect((await member.request.get('/api/transactions')).status()).toBe(401);
    expect((await secondSession.request.get('/api/transactions')).status()).toBe(401);
    const inactiveLogin = await member.request.post('/api/auth/test-login', { data: { email } });
    expect(inactiveLogin.status()).toBe(403);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload();
    await expect(row.getByText('Inactive', { exact: true })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: 'Joined' })).toBeVisible();
    await row.getByRole('button', { name: `Activate ${email}` }).click();
    await expect(row.getByText('Active', { exact: true })).toBeVisible();
    expect((await secondSession.request.get('/api/transactions')).status()).toBe(401);
    expect((await member.request.post('/api/auth/test-login', { data: { email } })).ok()).toBeTruthy();
    expect((await member.request.get('/api/transactions')).ok()).toBeTruthy();
  } finally {
    await member.close();
    await secondSession.close();
  }
});
