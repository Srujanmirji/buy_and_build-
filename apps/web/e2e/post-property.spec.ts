import { expect, test } from '@playwright/test';

import { signIn } from './session';

/** A 1×1 PNG, small enough to inline and real enough for the API's image check. */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
/** Not the poster's own number, which signIn below uses. */
// Not 98450 12345: the sign-in dialog on every page uses that as its placeholder.
const SECOND_NUMBER = '9845067890';

test('an owner posts a flat to rent through every step, and the public page shows visits but not the second number', async ({
  page,
}, testInfo) => {
  // Seven steps and an upload take longer than the default 30 seconds.
  test.setTimeout(90_000);
  // The choice cards draw a styled span over each real input (opacity 0), so
  // Playwright's checks see the click as intercepted; force skips that check
  // and the click still lands on the label, as a person's would.
  // A retry needs a new number: the first attempt already onboarded this one.
  await signIn(page, `980000050${testInfo.retry}`, 'Priya Poster');
  await page.goto('/properties/post');

  // What are you listing?
  await page.getByRole('radio', { name: 'Owner', exact: true }).check({ force: true });
  await page.getByRole('radio', { name: 'Rent it out', exact: true }).check({ force: true });
  await page.getByRole('radio', { name: 'Flat / Apartment', exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Where is it?
  await expect(page.getByRole('heading', { name: /Where is it/ })).toBeVisible();
  const pincode = page.getByLabel('Pincode', { exact: true });
  await pincode.fill('580020');
  // The lookup has answered once the field says where it is.
  await expect(pincode).toHaveAccessibleDescription(/hubballi/i);
  await page.getByLabel('Locality', { exact: true }).fill('Vidyanagar');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Property profile
  await expect(page.getByRole('heading', { name: /Property profile/ })).toBeVisible();
  // Through the visible label: the page is still gliding to its top, and a forced click does not wait for that.
  const twoBhk = page.getByRole('radio', { name: '2 BHK', exact: true });
  await page.locator('label').filter({ has: twoBhk }).click();
  await expect(twoBhk).toBeChecked();
  await page.getByLabel('Built-up area', { exact: true }).fill('1050');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Price and terms
  await expect(page.getByRole('heading', { name: /Price and terms/ })).toBeVisible();
  await page.getByLabel('Monthly rent', { exact: true }).fill('15000');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Photos and a title
  await expect(page.getByRole('heading', { name: /Photos and a title/ })).toBeVisible();
  await page.getByLabel(/^Photos/).setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: TINY_PNG });
  await expect(page.getByRole('list', { name: 'Photos you picked' }).getByRole('listitem')).toHaveCount(1);
  // It goes up to the draft as soon as it is picked; Continue waits until it is there.
  await expect(page.getByRole('list', { name: 'Photos you picked' }).getByText('Uploaded', { exact: true })).toBeVisible();
  await page.getByLabel('Listing title', { exact: true }).fill('2 BHK flat for rent in Vidyanagar');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Amenities and rules
  await expect(page.getByRole('heading', { name: /Amenities and rules/ })).toBeVisible();
  // Clicked by its words, as a person would; a forced click on the hidden box once missed.
  await page.getByText('I own this property.', { exact: true }).click();
  await expect(page.getByLabel('I own this property.', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // Review and post
  await expect(page.getByRole('heading', { name: /Review and post/ })).toBeVisible();
  // Clicked through the visible label: a forced click on the hidden input can miss.
  const weekdays = page.getByRole('radio', { name: 'Weekdays', exact: true });
  await page.locator('label').filter({ has: weekdays }).click();
  await expect(weekdays).toBeChecked();
  const anyTime = page.getByLabel('Any time of day', { exact: true });
  await page.locator('label').filter({ has: anyTime }).click();
  await expect(anyTime).not.toBeChecked();
  await page.getByLabel('From', { exact: true }).fill('10:00');
  await page.getByLabel('To', { exact: true }).fill('18:00');
  await page.getByLabel(/Second contact number/).fill(SECOND_NUMBER);
  await expect(page.getByLabel('Agents may contact me', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Post listing', exact: true }).click();

  // After posting: live, with its strength and what to do next.
  await expect(page.getByRole('heading', { name: 'Your listing is live' })).toBeVisible();
  await expect(page.getByLabel(/Listing strength/)).toBeVisible();
  // A tip leads to the step of the edit form that fixes it.
  await expect(page.getByRole('link', { name: 'Add details' })).toHaveAttribute('href', /^\/properties\/edit\/[0-9a-f-]+\?step=details$/);

  const listingPath = await page.getByRole('link', { name: 'See your listing' }).getAttribute('href');
  expect(listingPath).toMatch(/^\/properties\/PROP-/);
  await page.goto(listingPath!);

  await expect(page.getByText('Weekdays, 10:00–18:00')).toBeVisible();
  // Private means absent from the page source, not hidden by CSS.
  const html = await page.content();
  expect(html).not.toContain(SECOND_NUMBER);
  expect(html).not.toContain('98450 67890');
});
