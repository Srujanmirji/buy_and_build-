import { expect, test } from '@playwright/test';

import { signIn } from './session';

test('a new number signs in, finishes onboarding and lands on its account', async ({ page }) => {
  await signIn(page, '9800000101', 'Ravi Signin');

  await expect(page).toHaveURL(/\/account/);
  await page.reload();
  // The session is a cookie the server set, so it survives a reload.
  await expect(page.getByRole('link', { name: /Ravi/ }).first()).toBeVisible();
});
