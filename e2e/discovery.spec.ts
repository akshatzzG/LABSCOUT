import { expect, test } from '@playwright/test';

/**
 * M5 gate: typo-tolerant discovery, price comparison sorted to the paise,
 * unverified laboratories unreachable, and SEO metadata wired on public pages.
 *
 * Requires the local stack seeded by `supabase/seed.sql`:
 *
 *   npm run db:start
 *   npm run db:reset
 *   E2E_SUPABASE=1 npm run e2e
 *
 * The seed creates Demo Diagnostics (verified, ₹450.50 CBC), City Care
 * Pathology (verified, ₹520 CBC) and Draft Diagnostics (unverified, ₹100 CBC).
 * The draft price must never be reachable.
 */
test.describe('public discovery and price comparison', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

  test('a typo finds CBC, prices sort to the paise, and filters narrow the list', async ({
    page,
  }) => {
    await page.goto('/tests');

    await page.getByLabel('Search tests').fill('complet blood count');
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    const resultHeading = page.getByRole('heading', { name: /Results for/ });
    await expect(resultHeading).toBeVisible();
    await expect(page.getByRole('link', { name: 'Complete Blood Count (CBC)' })).toBeVisible();

    await page.getByRole('link', { name: 'Compare prices' }).first().click();
    await expect(page).toHaveURL(/\/tests\/complete-blood-count-cbc$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Complete Blood Count (CBC)' }),
    ).toBeVisible();

    const table = page.getByRole('table', {
      name: 'Laboratory price comparison for Complete Blood Count (CBC)',
    });
    await expect(table).toBeVisible();

    // Price ascending: the cheapest verified offer is first, and the paise are
    // shown, not rounded.
    const firstRow = table.getByRole('row').nth(1);
    await expect(firstRow).toContainText('Demo Diagnostics');
    await expect(firstRow).toContainText('₹450.50');
    await expect(table.getByRole('row').nth(2)).toContainText('City Care Pathology');
    await expect(table.getByRole('row').nth(2)).toContainText('₹520');

    // The unverified laboratory's ₹100 price is unreachable.
    await expect(table).not.toContainText('Draft Diagnostics');
    await expect(page.getByText('₹100')).toHaveCount(0);

    await page.getByLabel('Sort by').selectOption('price_desc');
    await expect(table.getByRole('row').nth(1)).toContainText('City Care Pathology');

    await page.getByLabel('Home collection only').check();
    await expect(table.getByRole('row').nth(1)).toContainText('Demo Diagnostics');
    await expect(table).not.toContainText('City Care Pathology');
  });

  test('the lab profile publishes offered tests and packages without faking booking', async ({
    page,
  }) => {
    await page.goto('/laboratories/demo-diagnostics');

    await expect(page.getByRole('heading', { level: 1, name: 'Demo Diagnostics' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Offered tests and prices' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Complete Blood Count (CBC)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Packages' })).toBeVisible();
    await expect(page.getByText('Basic Health Check')).toBeVisible();
    await expect(page.getByText('Booking requests are not open yet')).toBeVisible();
    await expect(page.getByText('Patient reviews')).toBeVisible();
  });

  test('the laboratory directory filters by area and hides an unverified lab', async ({ page }) => {
    await page.goto('/laboratories');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Laboratories in Indore' }),
    ).toBeVisible();

    await page.getByLabel('Area or pincode').fill('Palasia');
    await page.getByRole('button', { name: 'Apply area' }).click();

    await expect(page.getByRole('link', { name: 'City Care Pathology' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Demo Diagnostics' })).toHaveCount(0);

    await page.goto('/laboratories/draft-diagnostics');
    await expect(page.getByText('This laboratory is not available')).toBeVisible();
  });

  test('unified search returns both tests and laboratories', async ({ page }) => {
    await page.goto('/search?q=thyroid');

    await expect(page.getByRole('heading', { name: 'Tests' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Laboratories' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Thyroid Profile' })).toBeVisible();
  });

  test('public pages carry unique metadata and structured data', async ({ page }) => {
    await page.goto('/tests/complete-blood-count-cbc');

    await expect(page).toHaveTitle(/Complete Blood Count \(CBC\) price in Indore \| LabScout/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/tests\/complete-blood-count-cbc$/,
    );
    await expect(page.locator('script[data-page-json-ld="true"]')).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index,follow');

    await page.goto('/laboratories/demo-diagnostics');
    await expect(page).toHaveTitle(/Demo Diagnostics — laboratory in Indore \| LabScout/);
    await expect(page.locator('script[data-page-json-ld="true"]')).toHaveCount(1);

    for (const [path, heading] of [
      ['/how-it-works', 'Compare the same test, not marketing copy'],
      ['/about', 'Making diagnostic pricing legible'],
      ['/contact', 'Get in touch'],
      ['/terms', 'Terms of use'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
  });
});
