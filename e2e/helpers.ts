import { expect, type Page } from '@playwright/test';

export async function login(page: Page, email = 'admin@logistics.com'): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Dashboard' }).first()).toBeVisible();
}

export async function goTo(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label }).first().click();
}
