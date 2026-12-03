import { expect, test } from '@playwright/test';
import { goTo, login } from '../helpers';

async function openFirstShipment(page: import('@playwright/test').Page) {
  await page
    .getByRole('row')
    .filter({ hasText: 'SHP-2026-0001' })
    .getByRole('button', { name: 'View' })
    .click();
  await expect(page.getByRole('heading', { name: 'Live tracking' })).toBeVisible();
}

test('live tracking shows progress, ETA, and updates on a demo GPS ping', async ({ page }) => {
  await login(page, 'admin@logistics.com');
  await goTo(page, 'Shipments');
  await openFirstShipment(page);

  const progress = page.getByTestId('tracking-progress');
  const before = (await progress.innerText()).trim();

  await page.getByRole('button', { name: 'Send demo ping' }).click();

  await expect.poll(async () => (await progress.innerText()).trim()).not.toBe(before);
  await expect(page.getByTestId('tracking-eta')).toContainText('confidence');
  await expect(page.getByRole('status')).toContainText('Demo location advanced');
});

test('a driver can share browser GPS with the operations team', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -26.14, longitude: 28.24 });

  await login(page, 'admin@logistics.com');
  await goTo(page, 'Shipments');
  await openFirstShipment(page);

  await page.getByRole('button', { name: 'Share my GPS' }).click();
  await expect(page.getByRole('status')).toContainText('Location shared');
  await page.getByRole('button', { name: 'Stop sharing' }).click();
});
