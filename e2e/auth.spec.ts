import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';

/**
 * M2 gate: register → verify via the local mailbox → login → update profile →
 * delete account.
 *
 * Only runs when a local Supabase stack is up, because the flow needs a real
 * GoTrue instance and a mailbox:
 *
 *   npm run db:start
 *   E2E_SUPABASE=1 npm run e2e
 *
 * Playwright's config points the app at 127.0.0.1:54321, so nothing else needs
 * to be exported.
 */
const MAILBOX_URL = process.env.E2E_MAILBOX_URL ?? 'http://127.0.0.1:54324';

test.describe('authentication flow', () => {
  test.skip(!process.env.E2E_SUPABASE, 'Set E2E_SUPABASE=1 with `npm run db:start` running');

  test('register, verify, update profile, delete account', async ({ page, request }) => {
    const email = `e2e-${Date.now()}@example.com`;
    const password = 'corvid-harbour-42';
    const mailbox = email.split('@')[0];

    await page.goto('/signup');
    await page.getByLabel('Full name').fill('E2E Patient');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByLabel(/I have read and accept/).check();
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    // GoTrue writes the confirmation email to the local mailbox.
    const confirmationLink = await waitForEmailLink(request, mailbox, '/auth/callback');

    await page.goto(confirmationLink);
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
    await expect(page.getByText('Verified')).toBeVisible();

    await page.getByLabel('Full name').fill('E2E Patient Updated');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    await page.getByRole('button', { name: 'Delete my account' }).click();
    await page.getByLabel('Type DELETE to confirm').fill('DELETE');
    // The RPC requires a session created by a password sign-in in the last five
    // minutes (ADR-022), so deletion now proves password knowledge in the UI.
    await page.getByLabel('Current password').fill(password);
    await page.getByRole('button', { name: 'Permanently delete account' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Compare diagnostic');
  });

  test('password reset link opens the reset form', async ({ page, request }) => {
    const email = `e2e-reset-${Date.now()}@example.com`;
    const password = 'corvid-harbour-42';
    const mailbox = email.split('@')[0];

    // The account must exist first. Creating it through the UI also keeps the
    // test self-contained: no anon key has to be exported to the runner.
    await page.goto('/signup');
    await page.getByLabel('Full name').fill('E2E Reset');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByLabel(/I have read and accept/).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();

    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toContainText('If an account exists');

    const resetLink = await waitForEmailLink(request, mailbox, '/reset-password');
    await page.goto(resetLink);

    await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
    await page.getByLabel('New password').fill('harbour-corvid-84');
    await page.getByLabel('Confirm new password').fill('harbour-corvid-84');
    await page.getByRole('button', { name: 'Save new password' }).click();

    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  });
});

async function waitForEmailLink(
  request: APIRequestContext,
  mailbox: string,
  path: string,
): Promise<string> {
  const deadline = Date.now() + 45_000;

  while (Date.now() < deadline) {
    const list = await request.get(`${MAILBOX_URL}/api/v1/mailbox/${encodeURIComponent(mailbox)}`);

    if (list.ok()) {
      const messages = (await list.json()) as Array<{ id: string }>;

      for (const message of messages) {
        const detail = await request.get(
          `${MAILBOX_URL}/api/v1/mailbox/${encodeURIComponent(mailbox)}/${message.id}`,
        );
        if (!detail.ok()) continue;

        const payload = (await detail.json()) as { body?: { text?: string } };
        const text = (payload.body?.text ?? '').replace(/&amp;/g, '&');
        const escapedPath = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = text.match(new RegExp(`https?://[^\\s"'<>]+${escapedPath}[^\\s"'<>]*`));

        if (match) return match[0];
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`No ${path} email arrived in mailbox ${mailbox} within 45s`);
}
