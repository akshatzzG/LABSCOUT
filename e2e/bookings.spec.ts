import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * M6 gate: the patient request flow, the laboratory inbox and the state
 * machine as seen from both sides. Concurrency and idempotency are covered at
 * the database layer in `supabase/tests/bookings.test.sql`; this suite proves
 * the UI calls the same RPCs and exposes the resulting statuses.
 *
 * Requires the local stack and the seeded identities from `supabase/seed.sql`:
 *
 *   npm run db:start
 *   npm run db:reset
 *   E2E_SUPABASE=1 npm run e2e
 *
 * Seed accounts (local-only throwaways):
 *   patient@labscout.test / labscout-patient-2026
 *   owner@labscout.test   / labscout-owner-2026
 */
const PATIENT = {
  email: process.env.E2E_PATIENT_EMAIL ?? 'patient@labscout.test',
  password: process.env.E2E_PATIENT_PASSWORD ?? 'labscout-patient-2026',
};
const OWNER = {
  email: process.env.E2E_OWNER_EMAIL ?? 'owner@labscout.test',
  password: process.env.E2E_OWNER_PASSWORD ?? 'labscout-owner-2026',
};
const DEMO_LAB_ID = '11111111-1111-4111-8111-111111111111';

test.describe('booking lifecycle', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

  test('a request is confirmed and completed by the laboratory', async ({ page }) => {
    await signIn(page, PATIENT);
    const bookingNumber = await requestCbc(page);

    await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]+$/);
    await expect(page.getByText('Pending', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Status history')).toBeVisible();

    // --- Laboratory side ---------------------------------------------------
    await signOut(page);
    await signIn(page, OWNER);
    await page.goto(`/lab/${DEMO_LAB_ID}/bookings`);

    const row = page.getByRole('row').filter({ hasText: bookingNumber });
    await expect(row).toContainText('Pending');
    await row.getByRole('button', { name: 'Confirm' }).click();
    await expect(row).toContainText('Confirmed');

    await row.getByRole('button', { name: 'Complete' }).click();
    await expect(row).toContainText('Completed');

    // --- Patient sees the same timeline ------------------------------------
    await signOut(page);
    await signIn(page, PATIENT);
    await page.goto('/bookings');
    const card = page.getByRole('listitem').filter({ hasText: bookingNumber });
    await expect(card).toContainText('Completed');

    await card.getByRole('link', { name: 'View booking details' }).click();
    await expect(page.getByText('Status history')).toBeVisible();
    await expect(page.getByText(/pending → confirmed/)).toBeVisible();
    await expect(page.getByText(/confirmed → completed/)).toBeVisible();
  });

  test('a patient cancels and a laboratory rejects with a reason', async ({ page }) => {
    await signIn(page, PATIENT);

    // Patient-initiated cancellation of a pending request.
    const cancelledNumber = await requestCbc(page);
    await page.getByLabel('Reason (optional)').fill('Found another laboratory closer to home.');
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/pending → cancelled/)).toBeVisible();

    // Laboratory-initiated rejection of a different request.
    const rejectedNumber = await requestCbc(page);
    await signOut(page);
    await signIn(page, OWNER);
    await page.goto(`/lab/${DEMO_LAB_ID}/bookings`);

    const row = page.getByRole('row').filter({ hasText: rejectedNumber });
    await row.getByRole('button', { name: 'Reject' }).click();
    await page
      .getByLabel('Reason', { exact: true })
      .fill('The requested slot is no longer available.');
    await page.getByRole('button', { name: 'Confirm action' }).click();
    await expect(row).toContainText('Rejected');

    // The cancelled booking is still visible and cannot be acted on.
    await expect(page.getByRole('row').filter({ hasText: cancelledNumber })).toContainText(
      'Cancelled',
    );

    await signOut(page);
    await signIn(page, PATIENT);
    await page.goto(`/bookings`);
    const rejectedCard = page.getByRole('listitem').filter({ hasText: rejectedNumber });
    await expect(rejectedCard).toContainText('Rejected');
    await rejectedCard.getByRole('link', { name: 'View booking details' }).click();
    await expect(page.getByText(/pending → rejected/)).toBeVisible();
    await expect(page.getByText(/The requested slot is no longer available\./)).toBeVisible();
  });
});

/** Sends one CBC walk-in request and returns its booking number. */
async function requestCbc(page: Page): Promise<string> {
  await page.goto('/tests/complete-blood-count-cbc');

  const offerRow = page.getByRole('row').filter({ hasText: 'Demo Diagnostics' });
  await expect(offerRow).toBeVisible();
  await offerRow.getByRole('link', { name: 'Book this test' }).click();

  await expect(page).toHaveURL(new RegExp(`/book/${DEMO_LAB_ID}`));

  // The test is preselected from the link; pick a weekday within the 30-day
  // window so the lab's hourly slots are available.
  await expect(page.getByRole('checkbox', { name: /Complete Blood Count/ })).toBeChecked();
  await page.getByLabel('Preferred date').fill(nextWeekdayIST());

  await page.getByRole('button', { name: 'Continue to your details' }).click();
  await page.getByRole('button', { name: 'Review booking' }).click();

  await expect(page.getByText('Estimated total')).toBeVisible();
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
