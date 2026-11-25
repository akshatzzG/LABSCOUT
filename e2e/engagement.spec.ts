import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { enableAdminMfa } from './helpers/mfa';

/**
 * M7 gate: real dashboard aggregates, the review completion rule, complaint
 * triage, notification centre, staff isolation and admin MFA.
 *
 * Requires a reset local stack and the seeded identities from `supabase/seed.sql`:
 *
 *   npm run db:start
 *   npm run db:reset
 *   E2E_SUPABASE=1 npm run e2e
 *
 * Local-only throwaway accounts:
 *   patient@labscout.test          / labscout-patient-2026
 *   owner@labscout.test            / labscout-owner-2026
 *   admin@labscout.test            / labscout-admin-2026 (MFA gate)
 *   admin-engagement@labscout.test / labscout-admin-2026 (triage)
 */
const PATIENT = {
  email: process.env.E2E_PATIENT_EMAIL ?? 'patient@labscout.test',
  password: process.env.E2E_PATIENT_PASSWORD ?? 'labscout-patient-2026',
};
const OWNER = {
  email: process.env.E2E_OWNER_EMAIL ?? 'owner@labscout.test',
  password: process.env.E2E_OWNER_PASSWORD ?? 'labscout-owner-2026',
};
const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin-engagement@labscout.test',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'labscout-admin-2026',
};
const ADMIN_MFA = {
  email: 'admin@labscout.test',
  password: 'labscout-admin-2026',
};
const DEMO_LAB_ID = '11111111-1111-4111-8111-111111111111';
const CITY_LAB_ID = '22222222-2222-4222-8222-222222222222';

test.describe('engagement and dashboards', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

  test('a review becomes available only after completion and is visible to the lab', async ({
    page,
  }) => {
    await signIn(page, PATIENT);
    const bookingNumber = await requestCbc(page);
    const bookingUrl = page.url();

    // Gate: a pending booking has no review surface at all.
    await expect(page.getByText('Review this visit')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Submit review' })).toHaveCount(0);

    await signOut(page);
    await signIn(page, OWNER);
    await page.goto(`/lab/${DEMO_LAB_ID}/bookings`);

    const row = page.getByRole('row').filter({ hasText: bookingNumber });
    await row.getByRole('button', { name: 'Confirm' }).click();
    await expect(row).toContainText('Confirmed');
    await row.getByRole('button', { name: 'Complete' }).click();
    await expect(row).toContainText('Completed');

    await page.goto(`/lab/${DEMO_LAB_ID}/analytics`);
    await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
    await expect(page.getByText('Booking volume')).toBeVisible();
    await expect(page.getByText('Bookings today')).toBeVisible();

    await signOut(page);
    await signIn(page, PATIENT);
    await page.goto(bookingUrl);

    await expect(page.getByText('Review this visit')).toBeVisible();
    await page.getByRole('radio', { name: '5 stars' }).click();
    await page.getByLabel('Comment (optional)').fill('Clear report and a smooth collection visit.');
    await page.getByRole('button', { name: 'Submit review' }).click();
    await expect(page.getByText('You rated this visit 5/5')).toBeVisible();

    // One review per booking: the form is gone after a reload.
    await page.reload();
    await expect(page.getByText('You rated this visit 5/5')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit review' })).toHaveCount(0);

    await signOut(page);
    await signIn(page, OWNER);
    await page.goto(`/lab/${DEMO_LAB_ID}/reviews`);
    await expect(page.getByText('Clear report and a smooth collection visit.')).toBeVisible();

    await page.goto('/notifications');
    await expect(page.getByText('New patient review')).toBeVisible();
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(page.getByText('You are all caught up.')).toBeVisible();
  });

  test('a complaint is triaged by an admin and answered for the patient', async ({ page }) => {
    const subject = `E2E complaint ${Date.now()}`;
    const description = 'The collection centre changed my slot without telling me beforehand.';

    await signIn(page, PATIENT);
    await page.goto('/complaints');
    await page.getByLabel('Subject').fill(subject);
    await page.getByLabel('What happened?').fill(description);
    await page.locator('#complaint-lab').selectOption(DEMO_LAB_ID);
    await page.getByRole('button', { name: 'Submit complaint' }).click();

    const patientRow = page.getByRole('listitem').filter({ hasText: subject });
    await expect(patientRow).toContainText('Open');

    await signOut(page);
    await signIn(page, ADMIN);
    await enableAdminMfa(page);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible();
    await expect(page.getByText('Open complaints')).toBeVisible();

    await page.goto('/admin/complaints');
    const adminRow = page.getByRole('listitem').filter({ hasText: subject });
    await expect(adminRow).toContainText('Open');
    await adminRow.getByRole('combobox').selectOption({ label: 'E2E Engagement Admin' });
    await expect(adminRow).toContainText('Under review');

    await adminRow.getByRole('button', { name: 'Close complaint' }).click();
    await adminRow
      .getByLabel('Resolution shown to the patient')
      .fill('We spoke with the centre and confirmed the corrected slot with you.');
    await adminRow.getByRole('button', { name: 'Save outcome' }).click();
    await expect(adminRow).toContainText('Resolved');

    await signOut(page);
    await signIn(page, PATIENT);
    await page.goto('/complaints');
    const answered = page.getByRole('listitem').filter({ hasText: subject });
    await expect(answered).toContainText('Resolved');
    await expect(answered).toContainText('We spoke with the centre');

    await signOut(page);
    await signIn(page, OWNER);
    await page.goto(`/lab/${DEMO_LAB_ID}/complaints`);
    await expect(page.getByRole('listitem').filter({ hasText: subject })).toBeVisible();
  });

  test('a staff member of one lab cannot open another lab console', async ({ page }) => {
    await signIn(page, OWNER);
    await page.goto(`/lab/${DEMO_LAB_ID}/staff`);
    await page.getByLabel('Email address').fill(PATIENT.email);
    await page.getByRole('button', { name: 'Add member' }).click();
    await expect(page.getByText('Team member added')).toBeVisible();
    await expect(page.getByText(PATIENT.email)).toBeVisible();

    await signOut(page);
    await signIn(page, PATIENT);

    await page.goto(`/lab/${DEMO_LAB_ID}/analytics`);
    await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
    await page.goto(`/lab/${DEMO_LAB_ID}/staff`);
    await expect(page.getByRole('button', { name: 'Add member' })).toHaveCount(0);

    // Lab B is not in the patient's memberships; RLS denies the RPC behind this
    // page even if the route is reached directly.
    await page.goto(`/lab/${CITY_LAB_ID}/analytics`);
    await expect(page.getByRole('heading', { name: 'Laboratory not available' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Analytics' })).toHaveCount(0);
  });

  test('admin writes are blocked until a second factor is verified', async ({ page }) => {
    const testName = `E2E MFA Test ${Date.now()}`;

    await signIn(page, ADMIN_MFA);
    await page.goto('/admin/catalog');
    await page.getByRole('button', { name: 'New test' }).click();
    await page.getByLabel('Category').selectOption({ label: 'Biochemistry' });
    await page.getByLabel('Test name').fill(testName);
    await page.getByLabel('Typical turnaround (hours)').fill('24');
    await page.getByRole('button', { name: 'Create test' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Admin actions require a verified second factor',
    );

    await enableAdminMfa(page);
    await page.goto('/admin/catalog');
    await page.getByRole('button', { name: 'New test' }).click();
    await page.getByLabel('Category').selectOption({ label: 'Biochemistry' });
    await page.getByLabel('Test name').fill(testName);
    await page.getByLabel('Typical turnaround (hours)').fill('24');
    await page.getByRole('button', { name: 'Create test' }).click();
    await expect(page.getByText('Test created')).toBeVisible();
    await expect(page.getByText(testName)).toBeVisible();
  });
});

/** Sends one CBC walk-in request and returns its booking number. */
async function requestCbc(page: Page): Promise<string> {
  await page.goto('/tests/complete-blood-count-cbc');

  const offerRow = page.getByRole('row').filter({ hasText: 'Demo Diagnostics' });
  await expect(offerRow).toBeVisible();
  await offerRow.getByRole('link', { name: 'Book this test' }).click();
  await expect(page).toHaveURL(new RegExp(`/book/${DEMO_LAB_ID}`));

  await expect(page.getByRole('checkbox', { name: /Complete Blood Count/ })).toBeChecked();
  await page.getByLabel('Preferred date').fill(nextWeekdayIST());
  await page.getByRole('button', { name: 'Continue to your details' }).click();
  await page.getByRole('button', { name: 'Review booking' }).click();
  await page.getByRole('button', { name: 'Send booking request' }).click();

  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]+$/);
  const number = (await page.locator('h1').innerText()).trim();
  expect(number).toMatch(/^LS-\d{4}-\d{6}$/);
  return number;
}

/** YYYY-MM-DD for the next open day in Asia/Kolkata (the seed closes Sunday). */
function nextWeekdayIST(): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function signIn(page: Page, account: { email: string; password: string }) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/signin$/);
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}
