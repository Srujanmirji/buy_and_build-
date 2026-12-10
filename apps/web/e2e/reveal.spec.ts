import { expect, test } from '@playwright/test';

import { signIn } from './session';

const LISTING = '/properties/PROP-2026-000901';
const OWNER_PHONE = '+919800000201';

test('the owner’s number is absent until a signed-in visitor reveals it', async ({ page }) => {
  await page.goto(LISTING);
  // Locked means absent from the page source, not hidden by CSS.
  expect(await page.content()).not.toContain(OWNER_PHONE);

  await signIn(page, '9800000301', 'Asha Reveal');
  await page.goto(LISTING);
  expect(await page.content()).not.toContain(OWNER_PHONE);

  await page.getByRole('button', { name: 'Reveal contact number' }).click();
  await expect(page.getByText(OWNER_PHONE)).toBeVisible();
  await expect(page.getByText(/reveals left this month/)).toBeVisible();
});
