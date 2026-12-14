import { test, expect } from '@playwright/test';

test('Rostera login page loads correctly', async ({ page }) => {
  await page.goto(`${process.env.E2E_BASE_URL ?? 'http://localhost:3001'}/login`);

  await expect(
    page.getByRole('heading', { name: 'Log in' })
  ).toBeVisible();

  await expect(
    page.getByRole('button', { name: 'Log in' })
  ).toBeVisible();
});
