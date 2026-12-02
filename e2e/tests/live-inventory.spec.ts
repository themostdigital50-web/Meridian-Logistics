import { expect, test } from '@playwright/test';
import { goTo, login } from '../helpers';

test('stock adjustment on one client appears live on another warehouse client', async ({ browser }) => {
  const observerContext = await browser.newContext();
  const adminContext = await browser.newContext();
  const observer = await observerContext.newPage();
  const admin = await adminContext.newPage();

  try {
    await login(observer, 'employee.jnb@logistics.com');
    await goTo(observer, 'Inventory');
    await observer.getByPlaceholder('Search product name, SKU or category...').fill('SKU-MECH-042');

    const observerRow = observer
      .getByRole('row')
      .filter({ hasText: 'SKU-MECH-042' })
      .filter({ hasText: 'Johannesburg' });
    await expect(observerRow).toBeVisible();
    const quantityCell = observerRow.locator('td').nth(3);
    const beforeText = (await quantityCell.innerText()).trim();
    const beforeQuantity = Number.parseInt(beforeText, 10);
    expect(Number.isFinite(beforeQuantity)).toBe(true);

    await login(admin, 'admin@logistics.com');
    await goTo(admin, 'Inventory');
    await admin.getByPlaceholder('Search product name, SKU or category...').fill('SKU-MECH-042');

    const adminRow = admin
      .getByRole('row')
      .filter({ hasText: 'SKU-MECH-042' })
      .filter({ hasText: 'Johannesburg' });
    await adminRow.getByRole('button', { name: 'Adjust' }).click();

    const dialog = admin.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('spinbutton').fill('1');
    await dialog.getByPlaceholder('e.g. Supplier delivery / Damaged goods').fill('Playwright live update');
    await dialog.getByRole('button', { name: 'Save adjustment' }).click();

    await expect(quantityCell).toContainText(String(beforeQuantity + 1));
  } finally {
    await observerContext.close();
    await adminContext.close();
  }
});
