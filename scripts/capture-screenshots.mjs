#!/usr/bin/env node
/**
 * Capture dashboard screenshots into docs/screenshots/.
 * Requires: make web (+ gateway with demo bootstrap), playwright chromium installed.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'docs/screenshots');
mkdirSync(outDir, { recursive: true });

const base = process.env.HARBOR_WEB_URL ?? 'http://127.0.0.1:3000';
const user = process.env.HARBOR_OPERATOR_USER ?? 'admin';
const pass = process.env.HARBOR_OPERATOR_PASSWORD ?? 'harbor-dev-change-me';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

async function shot(name, path) {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(outDir, name), fullPage: true });
  console.log('wrote', name);
}

await shot('01-landing.png', '/');
await page.goto(`${base}/login`);
await page.getByLabel('Username').fill(user);
await page.getByLabel('Password').fill(pass);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByRole('heading', { name: 'Overview' }).waitFor({ timeout: 20_000 });
await page.screenshot({ path: join(outDir, '02-overview.png'), fullPage: true });
console.log('wrote 02-overview.png');

for (const [file, path, heading] of [
  ['03-servers.png', '/dashboard/servers', 'Servers'],
  ['04-tools.png', '/dashboard/tools', 'Tools'],
  ['05-traffic.png', '/dashboard/traffic', 'Traffic'],
  ['06-policies.png', '/dashboard/policies', 'Policies'],
  ['07-playground.png', '/dashboard/playground', 'Playground'],
  ['08-settings.png', '/dashboard/settings', 'Settings'],
]) {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: heading }).waitFor({ timeout: 15_000 });
  await page.screenshot({ path: join(outDir, file), fullPage: true });
  console.log('wrote', file);
}

await browser.close();
console.log('screenshots in docs/screenshots/');
