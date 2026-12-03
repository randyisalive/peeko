import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOT_DIR = path.join(os.tmpdir(), 'peeko-rebrand-shots');

test.describe('v1.8.0 Peeko rebrand', () => {
  test('sign-in page, metadata, and manifest use the Peeko brand', async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in to Peeko' })).toBeVisible();
    await expect(page).toHaveTitle(/^Peeko — Know what's left to spend\./);
    await expect(page.getByText("Know what's left to spend.").first()).toBeVisible();
    await expect(page.getByText(/Peek at your money, stress-free/).first()).toBeVisible();
    await expect(page.locator('body')).not.toContainText('NabungYuk');

    // Peeko mascot logo is labelled "Peeko" and has a blinking eyelid that respects reduced motion.
    const logo = page.getByRole('img', { name: 'Peeko', exact: true }).first();
    await expect(logo).toBeVisible();
    await expect(logo.locator('.peeko-eyelid')).toHaveCount(1);

    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.ok()).toBeTruthy();
    const manifest = (await manifestRes.json()) as { name: string; short_name: string };
    expect(manifest.short_name).toBe('Peeko');
    expect(manifest.name).toContain('Peeko');
    expect(manifest.name).not.toContain('NabungYuk');
  });

  test('sidebar, mobile drawer, and key pages show Peeko without overflow (light & dark)', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const baseURL = `http://127.0.0.1:${process.env.E2E_PORT || '3100'}`;

    for (const theme of ['light', 'dark'] as const) {
      const ctx = await browser.newContext({ baseURL });
      try {
        await ctx.addInitScript((t) => {
          try {
            localStorage.setItem('finance_theme', t);
          } catch {}
        }, theme);
        const page = await ctx.newPage();

        const loginRes = await page.request.post('/api/auth/test-login', {
          data: { email: 'v180-rebrand@finsight.test', name: 'V180 Rebrand Tester' },
        });
        expect(loginRes.ok()).toBeTruthy();
        expect(
          (await page.request.post('/api/seed', { data: { action: 'reset' } })).ok()
        ).toBeTruthy();
        await page.request.patch('/api/settings', {
          data: { currency: 'IDR', theme, lastSeenVersion: '1.8.2', onboardingCompleted: true },
        });

        // Desktop: sidebar wordmark + no horizontal overflow
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/');
        const sidebar = page.locator('aside').first();
        await expect(sidebar.getByText('Peeko', { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
          .toBe(theme === 'dark');
        await expect(page.locator('body')).not.toContainText('NabungYuk');
        await page.screenshot({ path: `${SHOT_DIR}/overview-desktop-${theme}.png` });

        // Mobile 443x764: login, overview, loans, drawer
        await page.setViewportSize({ width: 443, height: 764 });
        await page.goto('/login');
        await expect(page.getByRole('heading', { name: 'Sign in to Peeko' })).toBeVisible({
          timeout: 15_000,
        });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
          .toBe(theme === 'dark');
        await page.screenshot({ path: `${SHOT_DIR}/login-mobile-${theme}.png`, fullPage: true });

        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Monthly Overview' })).toBeVisible({
          timeout: 15_000,
        });
        await page.screenshot({ path: `${SHOT_DIR}/overview-mobile-${theme}.png` });

        await page.goto('/loans', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('heading', { name: 'Loans & Debt' })).toBeVisible({
          timeout: 25_000,
        });
        await page.screenshot({ path: `${SHOT_DIR}/loans-mobile-${theme}.png` });

        await page.getByRole('button', { name: 'Open navigation menu' }).click();
        const drawer = page.locator('aside[data-drawer-scroll="true"]');
        await expect(drawer).toBeVisible();
        const wordmark = drawer.getByText('Peeko', { exact: true });
        await expect(wordmark).toBeVisible();
        await expect(async () => {
          const box = await wordmark.boundingBox();
          const drawerBox = await drawer.boundingBox();
          expect(box).not.toBeNull();
          expect(drawerBox).not.toBeNull();
          expect(box!.x).toBeGreaterThanOrEqual(drawerBox!.x);
          expect(box!.x + box!.width).toBeLessThanOrEqual(drawerBox!.x + drawerBox!.width);
        }).toPass({ timeout: 3000 });
        await page.screenshot({ path: `${SHOT_DIR}/drawer-mobile-${theme}.png` });

        // No horizontal overflow on the document at 443px
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflow).toBeLessThanOrEqual(1);
      } finally {
        await ctx.close();
      }
    }
  });
});
