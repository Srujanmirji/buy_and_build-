import { expect, test } from '@playwright/test';

import { choose } from './choices';
import { signIn } from './session';

/** The seeded owner's second listing; reporting it once hides nothing (three people are needed). */
const SEEDED = { code: 'PROP-2026-000902', title: '3 BHK in Saptapur' };

test('a buyer reports a listing and is thanked, and the listing stays up', async ({ page }, testInfo) => {
  await signIn(page, `980000074${testInfo.retry}`, 'Rita Reporter');

  await page.goto(`/properties/${SEEDED.code}`);
  await expect(page.getByRole('heading', { level: 1, name: SEEDED.title })).toBeVisible();

  await page.getByRole('button', { name: 'Report or block', exact: true }).click();
  await page.getByRole('button', { name: 'Report this listing', exact: true }).click();

  // Sending without a reason is refused, out loud.
  await page.getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Choose what is wrong with this listing.' })).toBeVisible();

  await choose(page, page.getByRole('radio', { name: /Wrong details/ }));
  await page.getByLabel(/Anything our team should know/).fill('The price on the page looks different from the board.');
  await page.getByRole('button', { name: 'Send report', exact: true }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Thanks — our team will check this listing.' })).toBeVisible();
  // One report takes nothing down: the page still reads as live.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: SEEDED.title })).toBeVisible();
});
