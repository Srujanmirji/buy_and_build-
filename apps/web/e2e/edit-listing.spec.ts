import { expect, test } from '@playwright/test';

import { choose } from './choices';
import { signIn } from './session';

/** A 1×1 PNG, small enough to inline and real enough for the API's image check. */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const NEW_TITLE = 'Renovated 2 BHK flat for rent in Vidyanagar';

test('an owner posts a flat, edits its rent and title, saves, and the public page shows both', async ({ page }, testInfo) => {
  // Posting seven steps, then editing four more, takes longer than 30 seconds.
  test.setTimeout(150_000);
  // A retry needs a new number: the first attempt already onboarded this one.
  await signIn(page, `980000072${testInfo.retry}`, 'Edwin Editor');

  // Post a flat to rent, as post-property.spec.ts does step by step.
  await page.goto('/properties/post');
  await choose(page, page.getByRole('radio', { name: 'Owner', exact: true }));
  await choose(page, page.getByRole('radio', { name: 'Rent it out', exact: true }));
  await choose(page, page.getByRole('radio', { name: 'Flat / Apartment', exact: true }));
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Where is it/ })).toBeVisible();
  const pincode = page.getByLabel('Pincode', { exact: true });
  await pincode.fill('580020');
  await expect(pincode).toHaveAccessibleDescription(/dharwad/i);
  await page.getByLabel('Locality', { exact: true }).fill('Vidyanagar');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Property profile/ })).toBeVisible();
  await choose(page, page.getByRole('radio', { name: '2 BHK', exact: true }));
  await page.getByLabel('Built-up area', { exact: true }).fill('1050');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Price and terms/ })).toBeVisible();
  await page.getByLabel('Monthly rent', { exact: true }).fill('15000');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Photos and a title/ })).toBeVisible();
  await page.getByLabel(/^Photos/).setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: TINY_PNG });
  await expect(page.getByRole('list', { name: 'Photos you picked' }).getByText('Uploaded', { exact: true })).toBeVisible();
  await page.getByLabel('Listing title', { exact: true }).fill('2 BHK flat for rent in Vidyanagar');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Amenities and rules/ })).toBeVisible();
  await page.getByText('I own this property.', { exact: true }).click();
  await expect(page.getByLabel('I own this property.', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Review and post/ })).toBeVisible();
  await page.getByRole('button', { name: 'Post listing', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your listing is live' })).toBeVisible();

  const listingPath = await page.getByRole('link', { name: 'See your listing' }).getAttribute('href');
  expect(listingPath).toMatch(/^\/properties\/PROP-/);
  // Several "next step" tips link to the edit page; any one carries the listing id.
  const editPath = await page.locator('a[href^="/properties/edit/"]').first().getAttribute('href');
  const editId = editPath?.match(/^\/properties\/edit\/([0-9a-f-]+)/)?.[1];
  expect(editId).toBeTruthy();

  // Edit it: the rent on one step, the title on another.
  await page.goto(`/properties/edit/${editId}?step=pricing`);
  await expect(page.getByRole('heading', { name: /Price and terms/ })).toBeVisible();
  const rent = page.getByLabel('Monthly rent', { exact: true });
  await expect(rent).toHaveValue('15000');
  await rent.fill('16000');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Photos and a title/ })).toBeVisible();
  const title = page.getByLabel('Listing title', { exact: true });
  await expect(title).toHaveValue('2 BHK flat for rent in Vidyanagar');
  await title.fill(NEW_TITLE);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Amenities and rules/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Review and save/ })).toBeVisible();
  // Editing saves; it never posts a second listing.
  await expect(page.getByRole('button', { name: 'Post listing' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/listings/);

  await page.goto(listingPath ?? '');
  await expect(page.getByRole('heading', { level: 1, name: NEW_TITLE })).toBeVisible();
  await expect(page.getByText(/16,000/).first()).toBeVisible();
});
