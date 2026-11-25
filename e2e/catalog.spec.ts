import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { enableAdminMfa } from './helpers/mfa';

/**
 * M4 gate: a manager publishes a price book, a multi-row save is one atomic
 * call, a package is built from offered tests, and an admin curates the
 * canonical catalogue.
 *
 * Requires the local stack and the seeded identities from `supabase/seed.sql`:
 *
 *   npm run db:start
 *   npm run db:reset
 *   E2E_SUPABASE=1 npm run e2e
 *
 * The seed catalogue contains Thyroid Profile, Complete Blood Count (CBC) and
 * Lipid Profile, so the spec does not depend on a second test run. Admin writes
 * require AAL2, so `npm run db:reset` must precede the E2E suite.
 */
const OWNER = {
  email: process.env.E2E_OWNER_EMAIL ?? 'owner@labscout.test',
  password: process.env.E2E_OWNER_PASSWORD ?? 'labscout-owner-2026',
};

const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin-catalog@labscout.test',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'labscout-admin-2026',
};

test.describe('catalog, prices and packages', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

  test('a manager saves a price book and a package, and an admin adds a canonical test', async ({
    page,
  }) => {
    const labName = `E2E Catalog Lab ${Date.now()}`;
    const newTestName = `E2E Test ${Date.now()}`;

    await signIn(page, OWNER);

    // --- Draft laboratory --------------------------------------------------
    await page.goto('/lab/new');
    await page.getByLabel('Laboratory name').fill(labName);
    await page.getByLabel('Contact number').fill('+919876500021');
    await page.getByLabel('Public email').fill(`e2e-catalog-${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page.getByText('Laboratory draft created')).toBeVisible();

    await openConsoleTab(page, 'Tests & prices');

    // --- Add and price three canonical tests -------------------------------
    await addTest(page, 'thyroid', /Thyroid Profile/, 'Thyroid Profile', {
      price: '450',
      mrp: '600',
    });
    await addTest(page, 'cbc', /Complete Blood Count/, 'Complete Blood Count (CBC)', {
      price: '250',
      mrp: '350',
    });
    await addTest(page, 'lipid', /Lipid Profile/, 'Lipid Profile', {
      price: '700',
      mrp: '900',
    });

    await page.getByRole('button', { name: 'Save all changes' }).first().click();
    await expect(page.getByText('Saved 3 prices')).toBeVisible();

    // The table now holds the saved rows and their MRP saving note.
    await expect(page.getByLabel('Price for Thyroid Profile')).toHaveValue('450.00');

    // --- Package builder ---------------------------------------------------
    await openConsoleTab(page, 'Packages');
    await page.getByRole('button', { name: 'New package' }).click();

    await page.getByLabel('Package name').fill('Basic Panel');
    await page.getByLabel('Package price (₹)').fill('600');
    await page.getByLabel('MRP (₹)').fill('950');

    await page.getByRole('checkbox', { name: /Thyroid Profile/ }).check();
    await page.getByRole('checkbox', { name: /Complete Blood Count/ }).check();

    // 450 + 250 = 700 itemised; the package at 600 saves the patient 100.
    await expect(page.getByText('₹100', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Create package' }).click();
    await expect(page.getByText('Package created')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Basic Panel' })).toBeVisible();

    // --- Admin canonical catalogue ----------------------------------------
    // Admin writes require AAL2; the seeded account enrols through the UI.
    await signOut(page);
    await signIn(page, ADMIN);
    await enableAdminMfa(page);

    await page.goto('/admin/catalog');
    await page.getByRole('button', { name: 'New test' }).click();
    await page.getByLabel('Category').selectOption({ label: 'Biochemistry' });
    await page.getByLabel('Test name').fill(newTestName);
    await page.getByLabel('Typical turnaround (hours)').fill('24');
    await page.getByRole('button', { name: 'Create test' }).click();
    await expect(page.getByText('Test created')).toBeVisible();
    await expect(page.getByText(newTestName)).toBeVisible();
  });
});

async function addTest(
  page: Page,
  query: string,
  resultName: RegExp,
  displayName: string,
  values: { price: string; mrp: string },
) {
  await page.getByLabel('Add a test from the catalogue').fill(query);
  await page.getByRole('button', { name: resultName }).first().click();
  await page.getByLabel(`Price for ${displayName}`).fill(values.price);
  await page.getByLabel(`MRP for ${displayName}`).fill(values.mrp);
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

async function openConsoleTab(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Laboratory console' })
    .getByRole('link', { name, exact: true })
    .click();
}
