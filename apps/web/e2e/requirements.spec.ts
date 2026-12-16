import { expect, test } from '@playwright/test';

import { choose } from './choices';
import { signIn } from './session';

test('a buyer posts what they are looking for and finds it under My requirements', async ({ page }, testInfo) => {
  await signIn(page, `980000073${testInfo.retry}`, 'Bhavana Buyer');

  await page.goto('/properties/requirements/new');
  await expect(page.getByRole('heading', { level: 1, name: 'Post what you are looking for' })).toBeVisible();

  await choose(page, page.getByRole('radio', { name: 'Rent', exact: true }));
  await choose(page, page.getByRole('checkbox', { name: 'Flat / Apartment', exact: true }));
  await page.getByRole('textbox', { name: 'City', exact: true }).fill('Hubballi');
  await choose(page, page.getByRole('checkbox', { name: '2 BHK', exact: true }));
  await page.getByRole('button', { name: 'Post requirement' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Your requirement is posted' })).toBeVisible();
  await page.getByRole('link', { name: 'View my requirements' }).click();

  await expect(page).toHaveURL(/\/properties\/requirements\/mine$/);
  const mine = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2, name: /^Rent · .* in Hubballi$/ }) });
  await expect(mine).toHaveCount(1);
  await expect(mine.getByText('Open', { exact: true })).toBeVisible();
});
