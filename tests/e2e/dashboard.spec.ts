import { expect, test } from '@playwright/test';

/**
 * Requires local demo stack:
 *   make demo && make gateway & make web
 * Demo operator: admin / harbor-dev-change-me
 */
test.describe('Harbor dashboard journey', () => {
  test('login, overview, playground, and traffic', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill('admin');
    await page.getByLabel('Password').fill('harbor-dev-change-me');
    await page.getByRole('button', { name: 'Sign in' }).click();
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
