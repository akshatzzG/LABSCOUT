import { expect, test } from '@playwright/test';

test.describe('public shell', () => {
  test('renders the value proposition', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/LabScout/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Compare diagnostic test prices',
    );
    await expect(page.getByText('Indore, Madhya Pradesh').first()).toBeVisible();
  });

  test('loads without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('shows a not-found state for unknown routes', async ({ page }) => {
    await page.goto('/this-route-does-not-exist');
    await expect(page.getByText('Page not found')).toBeVisible();
  });

  test('offers a keyboard skip link as the first focus target', async ({ page }) => {
    await page.goto('/');

    await page.keyboard.press('Tab');

    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  });

  test('renders the sign-in form', async ({ page }) => {
    await page.goto('/signin');

    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toHaveAttribute('type', 'password');
  });

  test('guards the account page without a session', async ({ page }) => {
    await page.goto('/account');

    // The guard sends anonymous visitors to sign in and remembers the target.
    await expect(page).toHaveURL(/\/signin\?next=%2Faccount$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('publishes the privacy notice', async ({ page }) => {
    await page.goto('/privacy');

    await expect(page.getByRole('heading', { name: 'Privacy Notice' })).toBeVisible();
    await expect(page.getByText(/Draft pending legal review/)).toBeVisible();
  });
});
