import { expect, test, type Page } from '@playwright/test';

import { choose } from './choices';
import { signIn } from './session';

/**
 * The API allows 160 sign-in calls per 15 minutes from one network, and every
 * spec spends some of them. These journeys therefore share ONE sign-in: one
 * browser page, signed in once, walked through each journey in order.
 */
test.describe.configure({ mode: 'serial' });

/** The seeded rental in apps/api/scripts/e2e-database.mjs. */
const SEEDED = { code: 'PROP-2026-000901', title: '2 BHK near Vidyanagar' };
/** The seeded owner's second listing; reporting it once hides nothing (three people are needed). */
const REPORTED = { code: 'PROP-2026-000902', title: '3 BHK in Saptapur' };
const SAVED_SEARCHES = '/v1/listings/saved-searches';
const LABEL = 'Properties to rent in Hubballi';
const NEW_TITLE = 'Renovated 2 BHK flat for rent in Vidyanagar';
/** A 1�1 PNG, small enough to inline and real enough for the API's image check. */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let page: Page;

test.beforeAll(async ({ browser }, testInfo) => {
  page = await browser.newPage();
  // A retry re-runs the group in a new worker; the first attempt already onboarded this number.
  await signIn(page, `980000070${testInfo.retry}`, 'Sana Journeys');
});

test.afterAll(async () => {
  await page.close();
});

test('a buyer finds the seeded rental in search, opens it, saves it and compares it', async () => {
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

test('a signed-in buyer saves a search, finds it in the account, and removes it', async () => {
  // Until the account's list has arrived the button saves in the browser only,
  // so wait for that answer before pressing it.
  const listLoaded = page.waitForResponse(
    (response) => response.url().includes(SAVED_SEARCHES) && response.request().method() === 'GET',
  );
  await page.goto('/properties/search?city=Hubballi&tab=rent');
  await expect(page.getByRole('heading', { level: 1, name: LABEL })).toBeVisible();
  await listLoaded;

  const saved = page.waitForResponse(
    (response) => response.url().includes(SAVED_SEARCHES) && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Save search' }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByRole('button', { name: 'Search saved' })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/account/searches');
  const link = page.getByRole('link', { name: LABEL });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', /^\/properties\/search\?.*city=Hubballi/);

  await page.getByRole('button', { name: `Remove saved search: ${LABEL}` }).click();
  await expect(page.getByText('No saved searches yet.')).toBeVisible();
});

test('an owner posts a flat, edits its rent and title, saves, and the public page shows both', async () => {
  // Posting seven steps, then editing four more, takes longer than 30 seconds.
  test.setTimeout(150_000);
  // Post a flat to rent, as post-property.spec.ts does step by step.
  await page.goto('/properties/post');
  await choose(page, page.getByRole('radio', { name: 'Owner', exact: true }));
  await choose(page, page.getByRole('radio', { name: 'Rent it out', exact: true }));
  await choose(page, page.getByRole('radio', { name: 'Flat / Apartment', exact: true }));
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(page.getByRole('heading', { name: /Where is it/ })).toBeVisible();
  const pincode = page.getByLabel('Pincode', { exact: true });
  await pincode.fill('580020');
  await expect(pincode).toHaveAccessibleDescription(/hubballi/i);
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

  await expect(page.getByRole('heading', { name: /Review and finish/ })).toBeVisible();
  // Editing saves; it never posts a second listing.
  await expect(page.getByRole('button', { name: 'Post listing' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save and finish', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/listings/);

  await page.goto(listingPath ?? '');
  await expect(page.getByRole('heading', { level: 1, name: NEW_TITLE })).toBeVisible();
  await expect(page.getByText(/16,000/).first()).toBeVisible();
});

test('a buyer posts what they are looking for and finds it under My requirements', async () => {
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

test('a buyer reports a listing and is thanked, and the listing stays up', async () => {
  await page.goto(`/properties/${REPORTED.code}`);
  await expect(page.getByRole('heading', { level: 1, name: REPORTED.title })).toBeVisible();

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
  await expect(page.getByRole('heading', { level: 1, name: REPORTED.title })).toBeVisible();
});
