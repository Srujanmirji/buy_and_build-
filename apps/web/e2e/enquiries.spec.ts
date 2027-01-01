import { expect, test } from '@playwright/test';

import { signIn } from './session';

/**
 * How buyers get materials now: an enquiry that puts them in touch with a
 * seller who serves their pincode (online ordering is off; DECISIONS.md,
 * 14 Dec 2026). The seed (apps/api/scripts/e2e-database.mjs) has one seller,
 * Dharwad Steel Depot, serving 580020 with a TMT bar. 580020 is the place a
 * new visitor starts with, so nothing needs picking.
 */
test('a buyer enquires with a seller near them, and the seller sees it and calls back', async ({
  page,
  browser,
}) => {
  await signIn(page, '9800000402', 'Ravi Builder');

  // The buyer finds the seller under Sellers near you and opens its shop.
  await page.goto('/materials');
  await expect(page.getByRole('heading', { name: 'Dharwad Steel Depot' })).toBeVisible();
  await page.getByRole('link', { name: /See all 1/ }).click();

  // At launch the shop's row adds to the buyer's list, and asking about one
  // product is on the product's own page.
  if (process.env.LAUNCH_CONFIG === '1') await page.goto('/materials/TMT-E2E');
  await page.getByRole('button', { name: 'Enquire now' }).click();
  await page.getByLabel(/Quantity, in kg/).fill('2000');
  await page.getByLabel(/Anything else/).fill('Need it at the site by Friday.');
  await page.getByRole('button', { name: 'Send to 1 seller' }).click();

  await expect(
    page.getByText(
      'Dharwad Steel Depot has your name and number and your question about Fe 500D TMT Bar.',
      { exact: false },
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  // Asking the same seller again is refused: they already have the buyer's
  // number, and nothing is sent twice.
  await page.getByRole('button', { name: 'Enquire now' }).click();
  await page.getByRole('button', { name: 'Send to 1 seller' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'You have already asked these sellers about this.',
  );

  // The seller, in a browser of their own, finds it and marks it called.
  const sellerContext = await browser.newContext();
  const seller = await sellerContext.newPage();
  await signIn(seller, '9800000601', 'Depot Owner');
  await seller.goto('/seller/enquiries');

  const enquiry = seller.getByRole('article', { name: 'Enquiry from Ravi Builder' });
  await expect(enquiry).toContainText('Fe 500D TMT Bar');
  await expect(enquiry).toContainText('Need it at the site by Friday.');
  await expect(enquiry).toContainText('New');
  // Sent once, however many times the buyer asked.
  await expect(seller.getByRole('article', { name: /^Enquiry from/ })).toHaveCount(1);

  await enquiry.getByRole('button', { name: 'Mark called' }).click();
  await expect(enquiry).toContainText('Called');
  await seller.reload();
  await expect(seller.getByRole('article', { name: 'Enquiry from Ravi Builder' })).toContainText(
    'Called',
  );

  await sellerContext.close();
});
