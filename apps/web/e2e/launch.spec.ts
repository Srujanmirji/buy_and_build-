import { expect, test } from '@playwright/test';

import { declineCookies, signIn } from './session';

/**
 * The site as it launches: free, prices shown, compare and connect with
 * sellers, nothing to order. Run with LAUNCH_CONFIG=1 (playwright.config.ts
 * turns both ordering switches off); a plain run skips this file, because the
 * ordering-on build is what e2e/checkout.spec.ts is for.
 *
 * Seeded by apps/api/scripts/e2e-database.mjs: an admin, and two owners with
 * a listing each, whose numbers must stay out of the page until revealed.
 */
test.skip(process.env.LAUNCH_CONFIG !== '1', 'runs only in the launch configuration');

const ADMIN_DIGITS = '9800000901';
const PHONE_ADMIN_DIGITS = '9800000903';
const FIRST = { code: 'PROP-2026-000901', phone: '+919800000201', title: '2 BHK near Vidyanagar' };
const SECOND = { code: 'PROP-2026-000902', phone: '+919800000202', title: '3 BHK in Saptapur' };

test('Premium is shown at its price, marked free, with nothing to buy', async ({ page }) => {
  await page.goto('/premium');

  await expect(
    page.getByRole('heading', { name: 'Everything is free while we launch.' }),
  ).toBeVisible();
  await expect(page.getByText('₹499')).toBeVisible();
  await expect(page.getByText('Free during launch — nothing to pay')).toBeVisible();
  await expect(
    page.getByText('Every account can see 5 contact numbers a month, free.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /buy|checkout|subscribe|pay|add to/i }),
  ).toHaveCount(0);

  // The footer's Premium link is the way in from anywhere.
  await page.goto('/about');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Premium' }).click();
  await expect(page).toHaveURL(/\/premium$/);
});

test('a product page takes an enquiry and has no cart', async ({ page }) => {
  // The steel is a seller's, so there is someone to ask; the platform's own
  // cement has no seller to enquire with.
  await page.goto('/materials/TMT-E2E');

  await expect(page.getByRole('heading', { name: 'Fe 500D TMT Bar' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to Order' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enquire now' }).first()).toBeVisible();
});

test('two listings compare side by side, with both numbers still locked', async ({ page }) => {
  await page.goto(`/properties/${FIRST.code}`);
  await declineCookies(page);
  for (const listing of [FIRST, SECOND]) {
    await page.goto(`/properties/${listing.code}`);
    await page.getByRole('button', { name: `Add to compare: ${listing.title}` }).click();
  }

  await page.goto('/properties/compare');
  await expect(page.getByText(FIRST.title).first()).toBeVisible();
  await expect(page.getByText(SECOND.title).first()).toBeVisible();
  const source = await page.content();
  expect(source).not.toContain(FIRST.phone);
  expect(source).not.toContain(SECOND.phone);
});

test('the reveal limit is the admin’s number, and re-opening a revealed number is free', async ({
  browser,
  page,
}) => {
  // The admin sets one reveal a month.
  await signIn(page, ADMIN_DIGITS, 'E2E Admin');
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Premium', exact: true }).click();
  const limit = page.getByLabel('Contact reveals per account per month');
  await expect(limit).toHaveValue('5');
  await limit.fill('1');
  await page.getByRole('button', { name: 'Save membership settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  try {
    // A visitor has one reveal: the first number opens, the second is refused.
    const visitor = await browser.newContext();
    const tab = await visitor.newPage();
    await signIn(tab, '9800000902', 'Leela Visitor');

    await tab.goto(`/properties/${FIRST.code}`);
    expect(await tab.content()).not.toContain(FIRST.phone);
    await tab.getByRole('button', { name: 'Reveal contact number' }).click();
    await expect(tab.getByText(FIRST.phone)).toBeVisible();

    await tab.goto(`/properties/${SECOND.code}`);
    expect(await tab.content()).not.toContain(SECOND.phone);
    await tab.getByRole('button', { name: 'Reveal contact number' }).click();
    await expect(tab.getByRole('alert')).toContainText(
      'You have used all 1 contact reveals this month.',
    );
    expect(await tab.content()).not.toContain(SECOND.phone);

    // The number already seen opens again without spending anything.
    await tab.goto(`/properties/${FIRST.code}`);
    await tab.getByRole('button', { name: 'Reveal contact number' }).click();
    await expect(tab.getByText(FIRST.phone)).toBeVisible();
    await visitor.close();
  } finally {
    // The database is shared with the specs that run after this one.
    await page.getByLabel('Contact reveals per account per month').fill('5');
    await page.getByRole('button', { name: 'Save membership settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('an admin reaches the Premium setting from the section menu', async ({ page }) => {
    await signIn(page, PHONE_ADMIN_DIGITS, 'E2E Phone Admin');
    await page.goto('/admin');

    // The sidebar is for wider screens; the menu stands in for it.
    await expect(page.getByRole('navigation', { name: 'Admin Navigation' })).toBeHidden();
    const menu = page.getByLabel('Admin section');
    expect((await menu.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    await menu.selectOption('premium');
    await expect(page).toHaveURL(/tab=premium/);
    await expect(page.getByLabel('Contact reveals per account per month')).toBeVisible();

    // Nothing pushes the page wider than the phone.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
