import { test, expect } from '@playwright/test';

test('Student can log in and view enrolled classes', async ({ page }) => {
  await page.goto(
    `${process.env.E2E_BASE_URL ?? 'http://localhost:3000'}/login`
  );

  await page.getByLabel('Email').fill('pnair@example.edu');
  await page.getByLabel('Password').fill('password');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(
    page.getByRole('heading', { name: 'Your classes' })
  ).toBeVisible();

  await expect(
    page.getByRole('link', { name: 'Database Systems' })
  ).toBeVisible();

  await expect(
    page.getByRole('link', { name: 'Machine Learning' })
  ).toBeVisible();
});
