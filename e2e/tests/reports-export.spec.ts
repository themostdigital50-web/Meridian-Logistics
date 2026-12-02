import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { goTo, login } from '../helpers';

test('reports refresh on demand and export CSV', async ({ page }) => {
  await login(page, 'admin@logistics.com');
  await goTo(page, 'Reports');

  await expect(page.getByRole('heading', { name: 'Historical & Operational Reports' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(/^meridian-logistics-report-daily-.*\.csv$/);
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const csv = await readFile(downloadPath!, 'utf8');
  expect(csv.length).toBeGreaterThan(0);
});
