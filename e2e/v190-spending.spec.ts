import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, prefix: string) {
  const response = await page.request.post('/api/auth/test-login', {
    data: { email: `${prefix}-${crypto.randomUUID()}@finsight.test` },
  });
  expect(response.ok()).toBeTruthy();
}

test('matches the daily calendar and summary to Spending filters', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'match-filters');
  const { categories } = await (await page.request.get('/api/categories')).json();
  const category = categories.find((item: { name: string }) => item.name === 'Groceries');
  const date = '2026-04-12';
  const response = await page.request.post('/api/transactions', {
    data: { type: 'expense', date, description: 'Split shop', amount: 2500,
      splits: [{ categoryId: category.id, amount: 800 }, { categoryId: null, amount: 1700 }] },
  });
  expect(response.ok()).toBeTruthy();

  await page.goto('/transactions');
  await page.getByRole('radio', { name: 'Daily review' }).click({ timeout: 25_000 });
  await page.getByLabel('Choose spending review date').fill(date);
  const calendar = page.getByRole('region', { name: 'Daily spending review' });
  const day = calendar.locator(`[data-calendar-date="${date}"]`);
  await expect(day.getByRole('button', { name: /Expenses:.*25\.00/ })).toBeVisible({ timeout: 15_000 });
  const toggle = page.getByRole('switch', { name: 'Match filters' });
  await expect(toggle).not.toBeChecked();
  await page.getByRole('combobox', { name: 'Filter by category' }).click();
  await page.getByRole('option', { name: 'Groceries', exact: true }).click();
  await toggle.click();
  await expect(day.getByRole('button', { name: /Expenses:.*8\.00.*1 transaction/ })).toBeVisible();
  await expect(page.getByRole('table').getByText('Split shop')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Search description, merchant, or tag...' }).fill('no match');
  await expect(day.getByRole('button', { name: /0 transactions/ })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).filter({ visible: true }).first().click();
  await expect(day.getByRole('button', { name: /Expenses:.*25\.00/ })).toBeVisible();

  for (const width of [360, 412, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(toggle).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});

test('links partial refunds without changing the ledger and preserves them through Trash and backup', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'refund-links');
  const date = '2026-04-12';
  const { account } = await (await page.request.post('/api/accounts', {
    data: { name: 'Cash wallet', type: 'cash', balance: 100000, currency: 'USD' },
  })).json();

  async function create(type: string, description: string, amount: number, dateOverride = date) {
    const response = await page.request.post('/api/transactions', {
      data: { type, description, amount, date: dateOverride, accountId: account.id },
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).transaction.id as number;
  }

  const purchase = await create('expense', 'Running shoes', 5000);
  const income = await create('income', 'Store credit', 1500, '2026-04-13');
  const second = await create('income', 'Store adjustment', 2000);
  const excess = await create('income', 'Large credit', 2000);
  const originalBalance = await (await page.request.get('/api/accounts')).json();
  const link = (id: number, purchaseId: number | null) =>
    page.request.patch(`/api/transactions/${id}/refund`, { data: { purchaseId } });

  await page.goto('/transactions');
  await page.getByRole('radio', { name: 'Daily review' }).click({ timeout: 25_000 });
  await page.getByLabel('Choose spending review date').fill('2026-04-13');
  await page.getByRole('row', { name: /Store credit/ }).getByRole('button', { name: 'Edit transaction' }).click();
  const panel = page.getByRole('region', { name: 'Refunds', exact: true });
  await panel.getByLabel('Original purchase').selectOption(String(purchase));
  await panel.getByRole('button', { name: 'Link refund' }).click();
  await expect(panel.getByText('Linked to Running shoes')).toBeVisible();
  for (const width of [360, 412, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(panel.getByRole('button', { name: 'Unlink refund' })).toBeVisible();
      expect(await panel.evaluate((section) => section.scrollWidth)).toBeLessThanOrEqual(
        (await panel.boundingBox())!.width
      );
    }
  }
  await page.keyboard.press('Escape');
  const calendar = page.getByRole('region', { name: 'Daily spending review' });
  await expect(calendar.locator('[data-calendar-date="2026-04-13"]').getByRole('button', { name: /Refunds:.*15\.00/ })).toBeVisible();
  expect((await link(second, purchase)).ok()).toBeTruthy();
  expect((await link(excess, purchase)).status()).toBe(409);
  expect(await (await page.request.get('/api/accounts')).json()).toEqual(originalBalance);

  const badEdit = await page.request.patch(`/api/transactions/${purchase}`, { data: { amount: 3000 } });
  expect(badEdit.status()).toBe(409);
  expect(await (await page.request.get('/api/accounts')).json()).toEqual(originalBalance);
  expect((await page.request.post('/api/ious', {
    data: { personName: 'Shop', amount: 1500, description: 'Same money', transactionId: purchase },
  })).status()).toBe(409);

  expect((await page.request.delete(`/api/transactions/${second}`)).ok()).toBeTruthy();
  expect(await (await page.request.get(`/api/transactions/${purchase}/refund`)).json())
    .toMatchObject({ original: 5000, refunded: 1500, netPaid: 3500 });
  expect((await link(excess, purchase)).status()).toBe(409);
  expect((await page.request.post('/api/transactions/trash/restore', { data: { ids: [second] } })).ok()).toBeTruthy();

  expect((await page.request.delete(`/api/transactions/${purchase}`)).ok()).toBeTruthy();
  expect(await (await page.request.get(`/api/transactions/${income}/refund`)).json())
    .toMatchObject({ purchase: { description: 'Running shoes', deletedAt: expect.any(String) } });
  expect((await page.request.post('/api/transactions/trash/restore', { data: { ids: [purchase] } })).ok()).toBeTruthy();
  expect((await link(second, null)).ok()).toBeTruthy();
  expect((await link(second, purchase)).ok()).toBeTruthy();

  const snapshot = await (await page.request.get('/api/backup')).json();
  const restore = await page.request.post('/api/backup', { data: snapshot });
  expect(restore.ok(), await restore.text()).toBeTruthy();
  const { transactions } = await (await page.request.get('/api/transactions?month=2026-04')).json();
  const restored = transactions.find((row: { description: string }) => row.description === 'Running shoes');
  expect(restored.id).not.toBe(purchase);
  expect(await (await page.request.get(`/api/transactions/${restored.id}/refund`)).json())
    .toMatchObject({ original: 5000, refunded: 3500, netPaid: 1500 });
});

test('saves, reapplies, renames, and deletes profile-specific filters', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, 'saved-filters');
  const { settings } = await (await page.request.get('/api/settings')).json();
  const scope = `/api/spending-filters?profileId=${settings.activeProfileId}`;
  const created = await page.request.post('/api/categories', { data: { name: 'Work', type: 'expense', bucket: 'wants' } });
  expect(created.ok()).toBeTruthy();
  const { category } = await created.json();

  await page.goto('/transactions');
  await page.getByRole('radio', { name: 'Daily review' }).click({ timeout: 25_000 });
  await page.getByRole('switch', { name: 'Match filters' }).click();
  for (const [name, option] of [
    ['Filter by category', 'Work'],
    ['Filter by type', 'Expenses'],
    ['Filter by receipt', 'Missing Receipt (Tax)'],
  ]) {
    await page.getByRole('combobox', { name }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
  }
  const region = page.getByRole('region', { name: 'Saved spending filters' });
  await region.getByRole('button', { name: 'Save current filters' }).click();
  await region.getByLabel('Filter name').fill('Work expenses missing receipts');
  await region.getByRole('button', { name: 'Save filters', exact: true }).click();
  await expect(region.getByText('Filters saved.')).toBeVisible();

  const { presets: [preset] } = await (await page.request.get(scope)).json();
  expect(preset.filters).toEqual({ search: '', type: 'expense', categoryId: String(category.id),
    accountId: 'all', receiptFilter: 'missing_tax_receipt', matchFilters: true });
  const { profile } = await (await page.request.post('/api/profiles', { data: { name: 'Side business' } })).json();
  const other = `/api/spending-filters?profileId=${profile.id}`;
  expect(await (await page.request.get(other)).json()).toEqual({ presets: [] });
  expect((await page.request.patch(`${other}&id=${preset.id}`, { data: { name: 'Wrong profile' } })).status()).toBe(404);

  await page.reload();
  await page.getByRole('radio', { name: 'Daily review' }).click();
  const date = page.getByLabel('Choose spending review date');
  await date.fill('2026-04-18');
  await region.getByRole('combobox', { name: 'Saved filters', exact: true }).selectOption(String(preset.id));
  await region.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(region.getByText('Applied Work expenses missing receipts.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Match filters' })).toBeChecked();
  await expect(date).toHaveValue('2026-04-18');

  await region.getByRole('button', { name: 'Rename', exact: true }).click();
  await region.getByLabel('Filter name').fill('Work receipts to find');
  await region.getByRole('button', { name: 'Save name' }).click();
  await expect(region.getByText('Filter renamed.')).toBeVisible();
  for (const width of [360, 412, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(region.getByRole('button', { name: 'Apply', exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }

  expect((await page.request.delete(`/api/categories/${category.id}`)).ok()).toBeTruthy();
  await region.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(region.getByText('Unavailable in this profile: category. These filters can’t be applied.')).toBeVisible();
  await expect(region.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
  await region.getByRole('button', { name: 'Delete', exact: true }).click();
  await region.getByRole('button', { name: 'Delete saved filter' }).click();
  await expect(region.getByText('Filter deleted.')).toBeVisible();

  await signIn(page, 'other-filter-owner');
  expect((await page.request.get(scope)).status()).toBe(404);
});
