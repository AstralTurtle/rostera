import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('Faculty can log in and view courses', async ({ page }) => {
  // Open the login page
  await page.goto(`${process.env.E2E_BASE_URL ?? 'http://localhost:3001'}/login`);

  // Log in with the local sample faculty account
  await page.getByLabel('Email').fill('mchen@example.edu');
  await page.getByLabel('Password').fill('password');
  await page.getByRole('button', { name: 'Log in' }).click();

  // Check that the courses page appears
  await expect(
    page.getByRole('heading', { name: 'Courses', exact: true })
  ).toBeVisible();

  // Check that the faculty member can see their course
  await expect(
    page.getByRole('link', { name: 'Database Systems' })
  ).toBeVisible();
});

test('Faculty can start and close an attendance session', async ({ page, context }) => {
    // Use a simulated location for testing
    await context.grantPermissions(['geolocation'], {
      origin: process.env.E2E_BASE_URL ?? 'http://localhost:3001',
    });

    await context.setGeolocation({
      latitude: 40.7128,
      longitude: -74.0060,
      accuracy: 20,
    });

    // Log in as faculty
    await page.goto(`${process.env.E2E_BASE_URL ?? 'http://localhost:3001'}/login`);

    await page.getByLabel('Email').fill('mchen@example.edu');
    await page.getByLabel('Password').fill('password');
    await page.getByRole('button', { name: 'Log in' }).click();

    // Verify the faculty homepage
    await expect(
      page.getByRole('heading', { name: 'Courses', exact: true })
    ).toBeVisible();

    // Start a new attendance session
    await page.getByRole('button', { name: 'Start session' }).click();

    // Verify the session opened
    await expect(page).toHaveURL(/\/classes\/1\/sessions\/\d+/);

    await expect(
      page.getByRole('heading', { name: 'Temporary code' })
    ).toBeVisible();

    // Click Close session
    await page.getByRole('button', { name: 'Close session' }).click();

    // Verify the confirmation dialog
    const dialog = page.getByRole('alertdialog');

    await expect(
      dialog.getByRole('heading', { name: 'Close this session?' })
    ).toBeVisible();

    // Cancel closing the session
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // Confirm the dialog disappeared
    await expect(dialog).not.toBeVisible();

    // The session should still be open
    await expect(
        page.getByRole('heading', { name: 'Temporary code' })
    ).toBeVisible();

    // Reopen the confirmation dialog
    await page.getByRole('button', { name: 'Close session' }).click();
    await expect(dialog).toBeVisible();

    // Confirm closing the session
    await dialog.getByRole('button', { name: 'Close session' }).click();


    // Verify the results page
    await expect(
      page.getByRole('heading', { name: 'Results' })
    ).toBeVisible();

    // Verify CSV download is available
    await expect(
      page.getByRole('button', { name: 'Download CSV' })
    ).toBeVisible();


  // Verify that the CSV file actually downloads
  const downloadPromise = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Download CSV' }).click();

  const download = await downloadPromise;

  // Check that the downloaded file has a CSV filename
  expect(download.suggestedFilename()).toMatch(
    /^attendance-session-\d+\.csv$/
   );

  // Read the downloaded CSV file
  const filePath = await download.path();
  const csvText = (await readFile(filePath, 'utf8')).replace(/^\uFEFF/, '');

  // Verify the CSV column headers
  const rows = csvText.trim().split(/\r?\n/);

  expect(rows[0]).toBe(
    'name,email,status,checked_in_at_utc,flag_reason'
  );

  // Verify that the three sample students appear
  expect(csvText).toContain('aokafor@example.edu');
  expect(csvText).toContain('jlee@example.edu');
  expect(csvText).toContain('pnair@example.edu');

  // Verify the CSV contains one header and three student rows
  expect(rows).toHaveLength(4);

  // All three students should be absent because nobody checked in
  for (const row of rows.slice(1)) {
    const columns = row.split(',');
    expect(columns[2]).toBe('absent');
  }

  });
