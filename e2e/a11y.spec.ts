import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { expectNoAxeViolations } from './helpers/a11y';

/**
 * M8 accessibility gate. The axe helper fails on WCAG 2.1 A/AA and
 * best-practice violations; the keyboard and reduced-motion tests cover the
 * parts of the pass that axe cannot infer from a static DOM.
 *
 * Seeded-page tests need the local stack from `supabase/seed.sql`:
 *   npm run db:start && npm run db:reset
 *   E2E_SUPABASE=1 npm run e2e
 */
const PATIENT = {
  email: process.env.E2E_PATIENT_EMAIL ?? 'patient@labscout.test',
  password: process.env.E2E_PATIENT_PASSWORD ?? 'labscout-patient-2026',
};
test.describe('accessibility', () => {
  test('home has no axe violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await expectNoAxeViolations(page, 'home');
  });

  test('sign-in has no axe violations', async ({ page }) => {
    await page.goto('/signin');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    await expectNoAxeViolations(page, 'sign-in');
  });

  test('privacy notice has no axe violations', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: 'Privacy Notice' })).toBeVisible();

    await expectNoAxeViolations(page, 'privacy notice');
  });

  test('the skip link is the first keyboard target and moves focus to main', async ({ page }) => {
    await page.goto('/');

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS('outline-style', 'solid');

    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'LabScout' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/$/);
  });

  test('client-side navigation moves focus to the new page', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('navigation', { name: 'Discover' })
      .getByRole('link', { name: 'Tests' })
      .click();

    await expect(page).toHaveURL(/\/tests$/);
    await expect(page.locator('main')).toBeFocused();
  });

  test.describe('seeded public flows', () => {
    test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

    test('laboratory directory has no axe violations', async ({ page }) => {
      await page.goto('/laboratories');
      await expect(page.getByRole('heading', { level: 1, name: /Laboratories/ })).toBeVisible();

      await expectNoAxeViolations(page, 'laboratory directory');
    });

    test('laboratory profile has no axe violations', async ({ page }) => {
      await page.goto('/laboratories/demo-diagnostics');
      await expect(page.getByRole('heading', { level: 1, name: 'Demo Diagnostics' })).toBeVisible();

      await expectNoAxeViolations(page, 'laboratory profile');
    });

    test('search accepts keyboard input and Enter', async ({ page }) => {
      await page.goto('/tests');

      const search = page.getByLabel('Search tests');
      await search.focus();
      await page.keyboard.type('cbc');
      await page.keyboard.press('Enter');

      await expect(page.getByRole('heading', { name: /Results for/ })).toBeVisible();
    });

    test('price comparison has no axe violations', async ({ page }) => {
      await page.goto('/tests/complete-blood-count-cbc');
      const table = page.getByRole('table', {
        name: 'Laboratory price comparison for Complete Blood Count (CBC)',
      });
      await expect(table).toBeVisible();

      await expectNoAxeViolations(page, 'price comparison');
    });

    test('booking form has no axe violations', async ({ page }) => {
      await signIn(page, PATIENT);
      await page.goto('/tests/complete-blood-count-cbc');
      const offerRow = page.getByRole('row').filter({ hasText: 'Demo Diagnostics' });
      await offerRow.getByRole('link', { name: 'Book this test' }).click();

      await expect(page.getByRole('checkbox', { name: /Complete Blood Count/ })).toBeChecked();
      await expectNoAxeViolations(page, 'booking form');
    });
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the stylesheet collapses animations when the OS asks for less motion', async ({ page }) => {
    await page.goto('/');

    const duration = await page.locator('body').evaluate((body) => {
      const doc = body.ownerDocument;
      const probe = doc.createElement('div');
      probe.className = 'animate-pulse';
      body.appendChild(probe);
      const value = doc.defaultView?.getComputedStyle(probe).animationDuration ?? '';
      probe.remove();
      return value;
    });

    expect(Number.parseFloat(duration)).toBeLessThan(0.001);
  });
});

async function signIn(page: Page, account: { email: string; password: string }) {
  await page.goto('/signin');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/signin$/);
}
