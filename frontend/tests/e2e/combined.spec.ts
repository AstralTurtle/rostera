import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const base = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

async function login(page: Page, email: string) {
  await page.goto(`${base}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('password');
  await page.getByRole('button', { name: 'Log in' }).click();
}

test('Faculty and students complete attendance together', async ({ browser }) => {
  test.setTimeout(120_000);

  const room = {
    latitude: 40.7128,
    longitude: -74.0060,
    accuracy: 20,
  };

  // Faculty starts a session
  const facultyContext = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: room,
  });
  const faculty = await facultyContext.newPage();

  await login(faculty, 'mchen@example.edu');
  await expect(faculty.getByRole('heading', {
    name: 'Courses', exact: true
  })).toBeVisible();

  // Clear a leftover session from a previous test run.
  const coursesUrl = faculty.url();
  const course = faculty.getByRole('listitem').filter({
    has: faculty.getByRole('link', { name: 'Database Systems', exact: true })
  });

  await expect(course).toBeVisible();

  const openSession = course.getByRole('link', { name: 'Open session' });

  if (await openSession.isVisible()) {
    await openSession.click();

    await faculty.getByRole('button', {
      name: 'Close session'
    }).click({ timeout: 10000 });

    await faculty.getByRole('alertdialog')
      .getByRole('button', { name: 'Close session' }).click();

    await expect(faculty.getByRole('heading', {
      name: 'Results'
    })).toBeVisible();

    await faculty.goto(coursesUrl);
  }

  await course.getByRole('button', {
    name: 'Start session'
  }).click({ timeout: 10000 });
  await expect(faculty).toHaveURL(/\/classes\/1\/sessions\/\d+/);

  // Read the complete attendance code.
  const codeText = faculty.getByRole('paragraph').filter({
    hasText: /^[A-Z0-9]{6}$/
  });

  const currentCode = async () => {
    await expect(codeText).toHaveCount(1);
    await expect(codeText).toHaveText(/^[A-Z0-9]{6}$/);
    return (await codeText.textContent())!.trim();
  };

  await currentCode();

  // Priya: wrong code, then successful check-in
  const priyaContext = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: room,
  });
  const priya = await priyaContext.newPage();

  await login(priya, 'pnair@example.edu');
  await expect(priya.getByRole('heading', {
    name: 'Your classes'
  })).toBeVisible();

  await priya.getByRole('link', { name: 'Check in' }).click();
  await priya.getByLabel('Attendance code').fill('INVALID');
  await priya.getByRole('button', { name: 'Check in' }).click();
  await expect(priya.getByRole('alert').filter({ hasText: 'Wrong code' }))
    .toContainText('Wrong code');

  // Verify that an expired attendance code is rejected.
  const expiredCode = await currentCode();

  // Wait for the faculty page to display a replacement code.
  await expect.poll(currentCode, {
    timeout: 40000,
    intervals: [250, 500, 1000],
  }).not.toBe(expiredCode);

  // Allow the server's 15-second grace period to expire.
  await new Promise(resolve => setTimeout(resolve, 16000));

  await priya.getByLabel('Attendance code').fill(expiredCode);
  await priya.getByRole('button', { name: 'Check in' }).click();

  await expect(priya.getByRole('alert').filter({
    hasText: 'expired'
  })).toBeVisible();

  // Confirm that the rejected code did not record attendance.
  await expect(faculty.getByRole('listitem')
    .filter({ hasText: 'pnair@example.edu' })
    .getByText('Not yet', { exact: true })).toBeVisible();

  // Retry using the current valid code.
  await priya.getByLabel('Attendance code').fill(await currentCode());
  await priya.getByRole('button', { name: 'Check in' }).click();
  await expect(priya.getByText("You're checked in.", {
    exact: true
  })).toBeVisible();

  // Jordan: location outside geofence
  const jordanContext = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: { ...room, latitude: 41.7128 },
  });
  const jordan = await jordanContext.newPage();

  await login(jordan, 'jlee@example.edu');
  await jordan.getByRole('link', { name: 'Check in' }).click();
  await jordan.getByLabel('Attendance code').fill(await currentCode());
  await jordan.getByRole('button', { name: 'Check in' }).click();
  await expect(jordan.getByRole('status')
    .filter({ hasText: 'outside the attendance area' }))
    .toBeVisible();

  // Amara: location permission denied
  const amaraContext = await browser.newContext();
  await amaraContext.grantPermissions([], { origin: base });
  const amara = await amaraContext.newPage();

  await login(amara, 'aokafor@example.edu');

  // Verify that browser location permission is denied.
  await expect.poll(() => amara.evaluate(async () =>
    (await navigator.permissions.query({
      name: 'geolocation'
    })).state
  )).toBe('denied');
  await amara.getByRole('link', { name: 'Check in' }).click();
  await amara.getByLabel('Attendance code').fill(await currentCode());
  await amara.getByRole('button', { name: 'Check in' }).click();
  await expect(amara.getByRole('status')
    .filter({ hasText: 'could not provide a location' }))
    .toBeVisible();

  // Faculty sees all check-ins
  await expect(faculty.getByRole('listitem')
    .filter({ hasText: 'pnair@example.edu' })
    .getByText('Present')).toBeVisible();

  await expect(faculty.getByRole('listitem')
    .filter({ hasText: 'jlee@example.edu' })
    .getByText('Flagged')).toBeVisible();

  await expect(faculty.getByRole('listitem')
    .filter({ hasText: 'aokafor@example.edu' })
    .getByText('Flagged')).toBeVisible();

  // Close session
  await faculty.getByRole('button', { name: 'Close session' }).click();
  await faculty.getByRole('alertdialog')
    .getByRole('button', { name: 'Close session' }).click();

  await expect(faculty.getByRole('heading', {
    name: 'Results'
  })).toBeVisible();

  // Download and verify CSV
  const downloadPromise = faculty.waitForEvent('download');
  await faculty.getByRole('button', { name: 'Download CSV' }).click();
  const download = await downloadPromise;

  const csv = (await readFile(await download.path(), 'utf8'))
    .replace(/^\uFEFF/, '');

  expect(csv).toContain('pnair@example.edu,present,');
  expect(csv).toContain('jlee@example.edu,flagged,');
  expect(csv).toContain('outside_geofence');
  expect(csv).toContain('aokafor@example.edu,flagged,');
  expect(csv).toContain('student_location_unavailable');

  await Promise.all([
    facultyContext.close(),
    priyaContext.close(),
    jordanContext.close(),
    amaraContext.close(),
  ]);
});
