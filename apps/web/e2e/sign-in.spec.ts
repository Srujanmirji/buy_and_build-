import { expect, test } from '@playwright/test';

import { declineCookies, signIn } from './session';

test('a new number signs in, finishes onboarding and lands on its account', async ({ page }) => {
  await signIn(page, '9800000101', 'Ravi Signin');

  await expect(page).toHaveURL(/\/account/);
  await page.reload();
  // The session is a cookie the server set, so it survives a reload.
  await expect(page.getByRole('link', { name: /Ravi/ }).first()).toBeVisible();
});

test('a wrong code shows the server’s message, and the right one still works', async ({ page }) => {
  await page.goto('/auth');
  await declineCookies(page);
  await page.getByLabel(/mobile number/i).fill('9800000102');
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Digit 1').pressSequentially('000000');
  await expect(page.getByText('That code is wrong or has expired.')).toBeVisible();

  await page.getByLabel('Digit 1').pressSequentially('123456');
  await expect(page).toHaveURL(/mode=onboarding/);
});
