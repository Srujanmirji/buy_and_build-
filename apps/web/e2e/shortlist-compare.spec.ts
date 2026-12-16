import { expect, test } from '@playwright/test';

import { signIn } from './session';

/** The seeded rental in apps/api/scripts/e2e-database.mjs. */
const SEEDED = { code: 'PROP-2026-000901', title: '2 BHK near Vidyanagar' };

test('a buyer finds the seeded rental in search, opens it, saves it and compares it', async ({ page }, testInfo) => {
  // A retry needs a new number: the first attempt already onboarded this one.
  await signIn(page, `980000070${testInfo.retry}`, 'Sana Shortlist');

  await page.goto('/properties/search?city=Hubballi&tab=rent');
  await expect(page.getByRole('heading', { level: 1, name: 'Properties to rent in Hubballi' })).toBeVisible();
  await page.getByRole('link', { name: SEEDED.title, exact: true }).first().click();

  await expect(page).toHaveURL(new RegExp(`/properties/${SEEDED.code}$`));
  await expect(page.getByRole('heading', { level: 1, name: SEEDED.title })).toBeVisible();

  // The button's words carry the state, and it settles once the server has the save.
  const save = page.getByRole('button', { name: 'Save property', exact: true });
  await save.click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();

  await page.getByRole('button', { name: `Add to compare: ${SEEDED.title}` }).click();
  await expect(page.getByRole('button', { name: `Remove from compare: ${SEEDED.title}` })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/properties/compare');
  const table = page.getByRole('region', { name: 'Comparison table' });
  await expect(table.getByRole('link', { name: SEEDED.title })).toHaveAttribute('href', `/properties/${SEEDED.code}`);
  await expect(table.getByRole('rowheader', { name: 'Price' })).toBeVisible();

  // The save is on the account, not just on this page.
  await page.goto('/account/saved');
  await expect(page.getByRole('link', { name: new RegExp(SEEDED.title) }).first()).toBeVisible();
});
