import { expect, test, type APIRequestContext } from '@playwright/test';

async function create(request: APIRequestContext, path: string, data: unknown) {
  const response = await request.post(path, { data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

test('matches a statement, preserves duplicate imports, and flags a changed transaction', async ({
  page,
}) => {
  const loginRes = await page.request.post('/api/auth/test-login', {
    data: { email: 'e2e-statement@finsight.test', name: 'E2E Statement User' },
  });
  expect(loginRes.ok()).toBeTruthy();
  const resetRes = await page.request.post('/api/seed', { data: { action: 'reset' } });
  expect(resetRes.ok()).toBeTruthy();

  const cfgRes = await page.request.get('/api/settings');
  expect(cfgRes.ok()).toBeTruthy();
  const cfgJson = (await cfgRes.json()) as { settings: { activeProfileId?: number } };
  const profileId = cfgJson.settings.activeProfileId || 1;
  const otherProfileId = profileId + 999;

  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const date = `${month}-05`;
  const { account: bank } = await create(page.request, '/api/accounts', {
    name: 'Review Checking',
    type: 'checking',
    balance: 10000,
    currency: 'USD',
    profileId,
  });
  const { account: card } = await create(page.request, '/api/accounts', {
    name: 'Review Card',
    type: 'credit_card',
    balance: 5000,
    currency: 'USD',
    profileId,
  });
  const { transaction: groceries } = await create(page.request, '/api/transactions', {
    accountId: bank.id,
    date,
    amount: 2500,
    type: 'expense',
    description: 'Split groceries',
    profileId,
    splits: [
      { amount: 1000, categoryId: null },
      { amount: 1500, categoryId: null },
    ],
  });
  const { transaction: transfer } = await create(page.request, '/api/transactions', {
    accountId: bank.id,
    toAccountId: card.id,
    date,
    amount: 2000,
    type: 'transfer',
    description: 'Card payment',
    profileId,
  });
  const { transaction: refund } = await create(page.request, '/api/transactions', {
    accountId: card.id,
    date,
    amount: 500,
    type: 'income',
    description: 'Store refund',
    profileId,
  });
  await create(page.request, '/api/transactions', {
    accountId: bank.id,
    date,
    amount: 2500,
    type: 'expense',
    description: 'Other workspace groceries',
    profileId: otherProfileId,
  });
  const forbidden = await page.request.get(
    `/api/statement-reviews?profileId=${otherProfileId}&month=${month}&accountId=${bank.id}`
  );
  expect(forbidden.status()).toBe(404);
  const scope = { accountId: bank.id, profileId, month };
  const change = (data: Record<string, unknown>) =>
    create(page.request, '/api/statement-reviews', { ...scope, ...data });
  const read = async (accountId: number) => {
    const response = await page.request.get(
      `/api/statement-reviews?profileId=${profileId}&month=${month}&accountId=${accountId}`
    );
    expect(response.ok()).toBeTruthy();
    return response.json();
  };

  await page.addInitScript(() => localStorage.setItem('finance_theme', 'system'));
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'Statement Review', exact: true }).click();
  await page.getByRole('button', { name: /Review Checking/ }).click();
  await page.getByLabel('Opening balance (USD)').fill('100');
  await page.getByLabel('Closing balance (USD)').fill('45');
  await page.getByRole('button', { name: 'Save statement details' }).click();
  await expect(page.getByText('Balance difference')).toContainText('-$55.00');

  const csv = [
    'Date,Description,Amount',
    `${date},Split groceries,-25`,
    `${date},Card payment,-20`,
    `${date},Missing bakery,-10`,
  ].join('\n');
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'november.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const importButton = page.getByRole('button', { name: 'Import statement lines', exact: true });
  await importButton.click();
  await expect(page.getByText('Added 3 statement lines.')).toBeVisible();
  let bankReview = await read(bank.id);
  expect(
    bankReview.selected.review.statementRows[0].candidates.map((row: { id: number }) => row.id)
  ).toEqual([groceries.id]);

  async function confirm(description: string, option: string) {
    const selector = page.getByRole('combobox', {
      name: `Suggested transactions for ${description}`,
      exact: true,
    });
    await selector.click();
    await page.getByRole('option', { name: `${date} · ${option}`, exact: true }).click();
    await page
      .getByRole('listitem')
      .filter({ has: selector })
      .getByRole('button', { name: 'Confirm match' })
      .click();
    await expect(page.getByText(`Matched to ${option}`, { exact: false })).toBeVisible();
  }

  await confirm('Split groceries', 'Split groceries');
  await confirm('Card payment', 'Card payment');
  await page.getByRole('button', { name: 'Add missing transaction' }).click();
  await expect(page.getByPlaceholder(/Trader Joes/i)).toHaveValue('Missing bakery');
  await page.getByRole('button', { name: 'Add Transaction', exact: true }).last().click();
  await confirm('Missing bakery', 'Missing bakery');
  await expect(page.getByText('Balance difference')).toContainText('$0.00');
  await page.getByRole('button', { name: 'Mark review complete' }).click();
  await expect(page.getByText('Review complete', { exact: true })).toBeVisible();

  await importButton.click();
  await expect(page.getByText('These statement lines are already in the review.')).toBeVisible();
  bankReview = await read(bank.id);
  expect(bankReview.selected.review.statementRows).toHaveLength(3);
  const ledger = await page.request.get(`/api/transactions?profileId=${profileId}&accountId=${bank.id}`);
  expect((await ledger.json()).transactions).toHaveLength(3);

  const cardScope = { ...scope, accountId: card.id };
  await change({
    ...cardScope,
    action: 'save',
    startDate: `${month}-01`,
    endDate: `${month}-28`,
    openingBalance: 5000,
    closingBalance: 2500,
  });
  await change({
    ...cardScope,
    action: 'import',
    rows: [
      { date, description: 'Card payment', signedAmount: 2000 },
      { date, description: 'Store refund', signedAmount: 500 },
    ],
  });
  const cardReview = await read(card.id);
  await change({
    ...cardScope,
    action: 'match',
    rowKey: cardReview.selected.review.statementRows[0].key,
    transactionId: transfer.id,
  });
  await change({
    ...cardScope,
    action: 'match',
    rowKey: cardReview.selected.review.statementRows[1].key,
    transactionId: refund.id,
  });
  expect((await read(card.id)).selected.summary.difference).toBe(0);

  const edited = await page.request.patch(`/api/transactions/${groceries.id}`, {
    data: { description: 'Edited groceries' },
  });
  expect(edited.ok()).toBeTruthy();
  await page.reload();
  await page.getByRole('button', { name: 'Statement Review', exact: true }).click();
  await page.getByRole('button', { name: /Review Checking/ }).click();
  await expect(page.getByText('Needs another look', { exact: false })).toBeVisible();
  await expect(page.getByText('Matched transaction changed or was deleted', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark review complete' })).toBeDisabled();

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator('html')).toHaveClass(
      colorScheme === 'dark' ? /dark/ : /^(?!.*\bdark\b).*$/
    );
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const opening = await page.getByLabel('Opening balance (USD)').boundingBox();
  const closing = await page.getByLabel('Closing balance (USD)').boundingBox();
  expect(Math.abs(opening!.y - closing!.y)).toBeLessThanOrEqual(1);

  const row = page.getByRole('listitem').filter({ hasText: 'Split groceries' });
  await row.getByRole('button', { name: 'Undo match' }).click();
  await confirm('Split groceries', 'Edited groceries');
  await page.getByRole('button', { name: 'Mark review complete' }).click();
  await expect(page.getByText('Review complete', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'View account transactions' }).click();
  await expect(page.getByRole('table').getByText('Edited groceries', { exact: true })).toBeVisible();

  const deleted = await page.request.delete(`/api/transactions/${groceries.id}`);
  expect(deleted.ok()).toBeTruthy();
  bankReview = await read(bank.id);
  expect(bankReview.selected.summary.changed).toBe(1);
  expect(bankReview.checklist.find((item: { id: number }) => item.id === bank.id)?.status).toBe(
    'needs_review'
  );

  const backup = await page.request.get('/api/backup');
  expect(backup.ok()).toBeTruthy();
  const snapshot = await backup.json();
  expect(snapshot.data.statementReviews).toHaveLength(2);
  await create(page.request, '/api/backup', snapshot);
  const restoredAccsRes = await page.request.get(`/api/accounts?profileId=${profileId}`);
  expect(restoredAccsRes.ok()).toBeTruthy();
  const restoredAccs = (await restoredAccsRes.json()) as {
    accounts: Array<{ id: number; name: string }>;
  };
  const restoredBank = restoredAccs.accounts.find((a) => a.name === 'Review Checking');
  expect(restoredBank).toBeDefined();
  expect((await read(restoredBank!.id)).selected.summary.changed).toBe(1);
});
