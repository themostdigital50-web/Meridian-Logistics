import { expect, test } from '@playwright/test';
import { goTo, login } from '../helpers';

test('admin role sees management navigation', async ({ page }) => {
  await login(page, 'admin@logistics.com');

  await expect(page.getByRole('button', { name: 'Employees' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reports' }).first()).toBeVisible();

  await goTo(page, 'Employees');
  await expect(page.getByRole('heading', { name: 'Employees & Access' })).toBeVisible();
});

test('employee role does not expose admin employee management', async ({ page }) => {
  await login(page, 'employee.jnb@logistics.com');

  await expect(page.getByRole('button', { name: 'Shipments' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Employees' })).toHaveCount(0);
});
