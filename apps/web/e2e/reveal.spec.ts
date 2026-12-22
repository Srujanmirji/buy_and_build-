import { expect, test, type Page } from '@playwright/test';

import { signIn } from './session';

const LISTING = '/properties/PROP-2026-000901';
const OWNER_PHONE = '+919800000201';
/** The seeded builder and its one live project (apps/api/scripts/e2e-database.mjs). */
const BUILDER = { path: '/properties/builders/e2e-builders', name: 'Hubli Homes Builders', project: 'Hubli Heights' };

/** One sign-in for both journeys: the API allows 160 sign-in calls per 15 minutes from one network. */
test.describe.configure({ mode: 'serial' });

let page: Page;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page.close();
});

test('the owner’s number is absent until a signed-in visitor reveals it', async () => {
  await page.goto(LISTING);
  // Locked means absent from the page source, not hidden by CSS.
  expect(await page.content()).not.toContain(OWNER_PHONE);

  // A retry re-runs the group in a new worker; the first attempt already onboarded the first number.
  await signIn(page, test.info().retry === 0 ? '9800000301' : `980000031${test.info().retry}`, 'Asha Reveal');
  await page.goto(LISTING);
  expect(await page.content()).not.toContain(OWNER_PHONE);

  await page.getByRole('button', { name: 'Reveal contact number' }).click();
  await expect(page.getByText(OWNER_PHONE)).toBeVisible();
  await expect(page.getByText(/reveals left this month/)).toBeVisible();
});

test('the same buyer sends a builder an enquiry about a project', async () => {
  await page.goto(BUILDER.path);
  await expect(page.getByRole('heading', { level: 2, name: `Ask ${BUILDER.name}` })).toBeVisible();

  await page.getByLabel('Your question').fill('Do you have 2 BHK units, and can I visit on Saturday?');
  await page.getByRole('button', { name: 'Send enquiry', exact: true }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'Enquiry sent' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: `${BUILDER.name} has your message about ${BUILDER.project}` })).toBeVisible();
});
