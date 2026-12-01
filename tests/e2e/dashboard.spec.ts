import { expect, test } from '@playwright/test';

/**
 * Requires local demo stack:
 *   make demo && make gateway & make web
 * Default loopback install uses passwordless local open UI.
 */
test.describe('Harbor dashboard journey', () => {
  test('overview, playground, and traffic without login form', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible({ timeout: 15_000 });

    await page.getByRole('link', { name: 'Servers' }).first().click();
    await expect(page.getByRole('heading', { name: 'Servers' })).toBeVisible();

    await page.getByRole('link', { name: 'Playground' }).first().click();
    await expect(page.getByRole('heading', { name: 'Playground' })).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Call tool' }).click();
    await expect(page.getByText('Duration')).toBeVisible();

    await page.getByRole('link', { name: 'Traffic' }).first().click();
    await expect(page.getByRole('heading', { name: 'Traffic' })).toBeVisible();
  });
});
