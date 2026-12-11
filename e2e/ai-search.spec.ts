import { expect, test, type Page } from '@playwright/test';

const screenshot = { animations: 'disabled', style: 'nextjs-portal { display: none }' } as const;

async function login(page: Page) {
  const response = await page.request.post('/api/auth/test-login', {
    data: { email: `records-search-${crypto.randomUUID()}@finsight.test` },
  });
  expect(response.ok()).toBeTruthy();
}

test('regular search stays live and can hand a question to the unavailable interpreter', async ({ page }, info) => {
  test.setTimeout(90_000);
  await login(page);
  const created = await page.request.post('/api/transactions', {
    data: { date: '2026-11-25', type: 'expense', amount: 1250, description: 'Real ledger bookstore' },
  });
  expect(created.ok()).toBeTruthy();
  const asks: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/api/ai/')) asks.push(request.url());
  });
  await page.goto('/transactions');
  const opener = page.getByRole('button', { name: 'Quick search' });
  await opener.click({ timeout: 25_000 });
  const dialog = page.getByRole('dialog', { name: 'Search Peeko' });
  await expect(dialog.getByRole('radio', { name: 'Search', exact: true })).toBeChecked();
  const search = dialog.getByRole('textbox', { name: 'Regular search' });
  await search.fill('Real ledger');
  await expect(dialog.getByRole('button', { name: /Real ledger bookstore/ })).toBeVisible();
  await expect(dialog.getByText('Pandan Bookshop')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Ask my records: Real ledger' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('AI Search is unavailable');
  await page.screenshot({ path: info.outputPath('live-unavailable.png'), ...screenshot });
  await dialog.getByRole('button', { name: 'Back to regular search' }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('Real ledger');
  expect(asks).toEqual([]);
  const close = dialog.getByRole('button', { name: 'Close quick search' });
  await close.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: /Real ledger bookstore/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('shows preview interpretations, editable chips and an editor with focus return', async ({ page }, info) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto('/dev/ai-search');
  await page.getByRole('button', { name: 'Open Ask my records preview' }).click({ timeout: 25_000 });
  const dialog = page.getByRole('dialog', { name: 'Ask my records preview' });
  await expect(dialog.getByText('Development preview · Sample records')).toBeVisible();
  await page.screenshot({ path: info.outputPath('preview-start-desktop.png'), ...screenshot });
  await dialog.getByRole('button', { name: 'Find work travel missing a tax receipt' }).click();
  await expect(dialog.getByText('Which receipt status do you mean?')).toBeVisible();
  await page.screenshot({ path: info.outputPath('preview-clarification.png'), ...screenshot });
  await dialog.getByRole('button', { name: 'Missing receipt (tax-deductible)', exact: true }).click();
  await expect(dialog.getByText('1 matching transaction', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Receipt: Missing receipt (tax-deductible)' }).click();
  await dialog.getByRole('combobox', { name: 'Receipt', exact: true }).selectOption('all');
  await expect(dialog.getByText('2 matching transactions')).toBeVisible();
  const match = dialog.getByRole('button', { name: /Studio train fare/ });
  await match.click();
  const editor = page.getByRole('dialog', { name: 'Edit Transaction' });
  await expect(editor.getByText('Sample transaction. Changes are disabled in this preview.')).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Close modal' })).toBeFocused();
  await expect(editor.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  await expect(editor.locator('input[value="Studio train fare"]')).toBeDisabled();
  await page.screenshot({ path: info.outputPath('preview-transaction-editor.png'), ...screenshot });
  await page.keyboard.press('Escape');
  await expect(match).toBeFocused();
  await expect(dialog.getByText('2 matching transactions')).toBeVisible();

  const question = dialog.getByRole('textbox', { name: 'Question about your records' });
  await question.fill('Show purchases and payments from November');
  await dialog.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(dialog.getByText('6 matching transactions')).toBeVisible();
  const totals = dialog.getByRole('list', { name: 'Totals by currency and type' });
  await expect(totals.getByText(/Spending.*IDR/)).toBeVisible();
  await expect(totals.getByText(/Spending.*USD/)).toBeVisible();
  await expect(totals.getByText(/Refunds.*IDR/)).toBeVisible();
  await expect(totals.getByText(/Transfers/)).toHaveCount(0);
  for (const width of [360, 412, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(question.locator('..')).toHaveCSS('background-color', colorScheme === 'dark' ? 'rgb(31, 27, 58)' : 'rgb(255, 255, 255)');
      await expect(dialog.getByText('6 matching transactions')).toBeVisible();
      const overflow = await dialog.evaluate((node) => node.scrollWidth > node.clientWidth);
      expect(overflow).toBe(false);
      await page.screenshot({ path: info.outputPath(`preview-results-${width}-${colorScheme}.png`), ...screenshot });
    }
  }
  await question.fill('Show partially refunded purchases');
  await dialog.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(dialog.getByRole('button', { name: /Partial refund \(preview\)/ })).toBeVisible();
});

test('handles cancellation, stale results, no results, errors and unavailable preview states', async ({ page }, info) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto('/dev/ai-search');
  const scenario = page.getByRole('combobox', { name: 'Preview scenario' });
  const opener = page.getByRole('button', { name: 'Open Ask my records preview' });
  const dialog = page.getByRole('dialog', { name: 'Ask my records preview' });
  const ask = () => dialog.getByRole('button', { name: 'Show purchases and payments from November' }).click();

  await scenario.selectOption('slow', { timeout: 25_000 });
  await opener.click();
  await page.clock.install();
  await ask();
  await expect(dialog.getByRole('status')).toHaveText('Reading your question…');
  await page.screenshot({ path: info.outputPath('preview-loading.png'), ...screenshot });
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.clock.fastForward(2300);
  await expect(dialog.getByText('Search canceled.')).toBeVisible();
  await expect(dialog.getByText('Peeko read this as')).toBeHidden();
  await ask();
  await page.clock.fastForward(1000);
  await dialog.getByRole('textbox', { name: 'Question about your records' }).fill('Show partially refunded purchases');
  await dialog.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.clock.fastForward(1300);
  await expect(dialog.getByRole('status')).toHaveText('Reading your question…');
  await page.clock.fastForward(1100);
  await expect(dialog.getByRole('button', { name: /Partial refund \(preview\)/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close preview' }).click();
  await opener.click();
  await ask();
  await dialog.getByRole('button', { name: 'Back to regular search' }).click();
  const regular = page.getByRole('dialog', { name: 'Search Peeko' });
  await expect(regular.getByRole('radio', { name: 'Search', exact: true })).toBeChecked();
  await regular.getByRole('button', { name: 'Close quick search' }).click();

  await scenario.selectOption('empty');
  await opener.click();
  await ask();
  await expect(dialog.getByText('No matching transactions')).toBeVisible();
  await page.screenshot({ path: info.outputPath('preview-no-results.png'), ...screenshot });
  await dialog.getByRole('button', { name: 'Clear all filters' }).click();
  await expect(dialog.getByText('6 matching transactions')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close preview' }).click();

  await scenario.selectOption('error');
  await opener.click();
  await ask();
  await expect(dialog.getByRole('alert')).toHaveText('Peeko couldn’t read that question');
  await page.screenshot({ path: info.outputPath('preview-error.png'), ...screenshot });
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Peeko couldn’t read that question');
  await expect(dialog.getByRole('button', { name: 'Back to regular search' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close preview' }).click();

  await scenario.selectOption('unavailable');
  await opener.click();
  await ask();
  await expect(dialog.getByRole('alert')).toHaveText('AI Search is unavailable');
  await expect(dialog.getByRole('button', { name: 'Back to regular search' })).toBeVisible();
});
