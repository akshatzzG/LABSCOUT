import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { enableAdminMfa } from './helpers/mfa';

/**
 * M3 gate: create → complete → submit → admin rejects → resubmit as v2 →
 * approve → publicly visible → suspended and hidden.
 *
 * Requires the local stack *and* the seeded identities from `supabase/seed.sql`:
 *
 *   npm run db:start
 *   E2E_SUPABASE=1 npm run e2e
 *
 * The seed accounts are local-only throwaways:
 *   owner@labscout.test       / labscout-owner-2026
 *   admin-labs@labscout.test  / labscout-admin-2026
 *
 * Admin writes need AAL2, so this spec enrols the seeded admin's TOTP factor.
 * Run `npm run db:reset` before the E2E suite.
 */
const OWNER = {
  email: process.env.E2E_OWNER_EMAIL ?? 'owner@labscout.test',
  password: process.env.E2E_OWNER_PASSWORD ?? 'labscout-owner-2026',
};

const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin-labs@labscout.test',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'labscout-admin-2026',
};

const PDF = {
  name: 'registration.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n% e2e fixture\n%%EOF\n'),
};

const PNG = {
  name: 'owner-id.png',
  mimeType: 'image/png',
  // 1×1 transparent PNG.
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
};

test.describe('laboratory onboarding and verification', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

  test('a laboratory is verified only after approval, and falls out of the directory when suspended', async ({
    page,
    browser,
  }) => {
    const labName = `E2E Diagnostics ${Date.now()}`;
    await signIn(page, OWNER);

    // --- Draft -------------------------------------------------------------
    await page.goto('/lab/new');
    await page.getByLabel('Laboratory name').fill(labName);
    await page.getByLabel('Contact number').fill('+919876500011');
    await page.getByLabel('Public email').fill(`e2e-lab-${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Create draft' }).click();

    await expect(page.getByText('Laboratory draft created')).toBeVisible();
    await expect(page).toHaveURL(/\/lab\/[0-9a-f-]+\/operations$/);

    // --- Address and hours -------------------------------------------------
    await page.getByLabel('Building and street').fill('12 Scheme 54');
    await page.getByLabel('Locality').fill('Vijay Nagar');
    await page.getByLabel('PIN code').fill('452010');
    await page.getByRole('button', { name: 'Save address' }).click();
    await expect(page.getByText('Address saved')).toBeVisible();

    // The default schedule is Mon–Sat open, Sunday closed.
    await page.getByRole('button', { name: 'Save schedule' }).click();
    await expect(page.getByText('Schedule saved')).toBeVisible();

    // --- A submission without documents is blocked -------------------------
    await openVerification(page);
    await expect(page.getByRole('button', { name: 'Submit for review' })).toBeDisabled();

    // --- Complete submission ----------------------------------------------
    await page.getByLabel('Upload Clinical Establishment registration').setInputFiles(PDF);
    await expect(page.getByText('registration.pdf')).toBeVisible();

    await page.getByLabel('Upload Owner identity proof').setInputFiles(PNG);
    await expect(page.getByText('owner-id.png')).toBeVisible();

    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByText('Submitted for review')).toBeVisible();
    await expect(page.getByText('Pending verification')).toBeVisible();

    // --- Rejection and resubmission ---------------------------------------
    await signOut(page);
    await signIn(page, ADMIN);
    const adminMfaSecret = await enableAdminMfa(page);

    await page.goto('/admin/verifications');
    await page
      .getByRole('listitem')
      .filter({ hasText: labName })
      .getByRole('link', { name: 'Review submission' })
      .click();

    await page.getByRole('radio', { name: /Request changes/ }).check();
    await page
      .getByLabel('Decision note')
      .fill('The registration certificate is cropped. Upload the full page.');
    await page.getByRole('button', { name: 'Record decision' }).click();
    await expect(page.getByText('Decision recorded')).toBeVisible();

    await signOut(page);
    await signIn(page, OWNER);

    await page.goto('/lab');
    await page.getByRole('link', { name: labName }).click();
    await openVerification(page);

    await expect(page.getByText('The registration certificate is cropped')).toBeVisible();

    await page
      .getByLabel('Upload Clinical Establishment registration')
      .setInputFiles({ ...PDF, name: 'registration-v2.pdf' });
    await page.getByLabel('Upload Owner identity proof').setInputFiles(PNG);
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByText('Submitted for review')).toBeVisible();

    // --- Approval ----------------------------------------------------------
    await signOut(page);
    await signIn(page, ADMIN);
    await enableAdminMfa(page, adminMfaSecret);

    await page.goto('/admin/verifications');
    await page
      .getByRole('listitem')
      .filter({ hasText: labName })
      .getByRole('link', { name: 'Review submission' })
      .click();

    await page.getByRole('radio', { name: /^Approve/ }).check();
    await page
      .getByLabel('Decision note')
      .fill('Registration and owner identity are legible and consistent.');
    await page.getByRole('button', { name: 'Record decision' }).click();

    // --- Public visibility -------------------------------------------------
    const anonymous = await browser.newContext();
    const visitor = await anonymous.newPage();

    await visitor.goto('/laboratories');
    await expect(visitor.getByText(labName)).toBeVisible();

    // --- Suspension --------------------------------------------------------
    await page.goto('/admin/labs');
    const row = page.getByRole('listitem').filter({ hasText: labName });
    await row.getByRole('button', { name: 'Suspend' }).click();
    await page.getByLabel('Reason').fill('Patient complaint upheld; repeat inspection due.');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByText('Laboratory suspended')).toBeVisible();

    await visitor.goto('/laboratories');
    await expect(visitor.getByText(labName)).toHaveCount(0);

    await anonymous.close();
  });
});

/**
 * The console nav and the overview page both contain a link whose accessible
 * name includes "verification", so scope to the nav and match exactly.
 */
async function openVerification(page: Page) {
  await page
    .getByRole('navigation', { name: 'Laboratory console' })
    .getByRole('link', { name: 'Verification', exact: true })
    .click();
}

async function signIn(page: Page, account: { email: string; password: string }) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}
