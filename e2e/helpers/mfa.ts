import { createHmac } from 'node:crypto';

import { expect, type Page } from '@playwright/test';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * RFC 6238 TOTP from the secret shown during enrolment. The E2E suite uses a
 * real authenticator secret rather than a bypass RPC, so the test proves the
 * same AAL2 path an admin uses in production.
 */
export function totpCode(secret: string, now = Date.now()): string {
  const clean = secret.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (clean.length === 0) throw new Error('TOTP secret is empty');

  let bits = '';
  for (const character of clean) {
    const index = BASE32.indexOf(character);
    if (index < 0) throw new Error(`Invalid base32 character: ${character}`);
    bits += index.toString(2).padStart(5, '0');
  }

  const bytes: number[] = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
  }
  const key = Buffer.from(bytes);
  if (key.length === 0) throw new Error('TOTP secret decoded to zero bytes');

  const counter = Math.floor(now / 1000 / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(buffer).digest();
  const dynamicOffset = digest[digest.length - 1] & 0x0f;
  const binary = (digest.readUInt32BE(dynamicOffset) & 0x7fffffff) % 1_000_000;
  return binary.toString().padStart(6, '0');
}

/**
 * Enrols a fresh TOTP factor through the visible admin UI and verifies it, or
 * challenges an existing factor when the caller kept its secret from an earlier
 * sign-in. Returns the secret so a test can re-authenticate after signing out.
 *
 * Tests must start from a reset local database: once a factor is verified its
 * secret is no longer displayed, and unenrolling requires an AAL2 session.
 */
export async function enableAdminMfa(page: Page, existingSecret?: string): Promise<string> {
  await page.goto('/admin/security');
  await expect(page.getByRole('heading', { name: 'Admin security' })).toBeVisible();

  const enroll = page.getByRole('button', { name: 'Enrol TOTP' });
  let secret = existingSecret;

  if (await enroll.isVisible()) {
    await enroll.click();
    secret = (await page.locator('code').innerText()).trim();
    await submitCode(page, secret, 'Verify and enable');
  } else {
    const start = page.getByRole('button', { name: 'Start verification' });
    if (await start.isVisible()) {
      if (!secret) {
        throw new Error('An MFA factor is already verified; reset the local database first');
      }
      await start.click();
      await submitCode(page, secret, 'Verify code');
    } else {
      await expect(page.getByText('Authenticator enabled')).toBeVisible();
      if (!secret) {
        throw new Error('An MFA factor is already verified; reset the local database first');
      }
    }
  }

  if (!secret) throw new Error('No TOTP secret was captured');

  // Refresh so the next admin RPC carries the aal2 claim from a real token.
  await page.reload();
  await expect(page.getByText(/Current session assurance: aal2/)).toBeVisible();
  return secret;
}

async function submitCode(page: Page, secret: string, buttonName: string): Promise<void> {
  const input = page.getByLabel('6-digit code');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await input.fill(totpCode(secret));
    await page.getByRole('button', { name: buttonName }).click();
    try {
      await expect(page.getByText('Second factor verified')).toBeVisible({ timeout: 3000 });
      return;
    } catch {
      // A code can straddle a 30-second boundary; retry once with a fresh one.
    }
  }
  throw new Error('TOTP verification did not succeed');
}
