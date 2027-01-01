import { expect, test } from '@playwright/test';

import { signIn, signInSeeded } from './session';

/**
 * "Your list": add materials, then send them to a shop at once. It exists only
 * while ordering is off, so this runs with LAUNCH_CONFIG=1 (playwright.config.ts).
 * The seed has a shop for this spec alone, Unkal Sand Supply on 580021.
 */
test.skip(process.env.LAUNCH_CONFIG !== '1', 'runs only in the launch configuration');

const PLACE = {
  pincode: '580021',
  district: 'DHARWAD',
  state: 'KARNATAKA',
  latitude: null,
  longitude: null,
  isDeliverable: true,
};

const SIZES = [
  { width: 375, height: 812, digits: '9800000403', name: 'Priya Phone' },
  { width: 1280, height: 800, digits: '9800000404', name: 'Kiran Desk' },
];

for (const { width, height, digits, name } of SIZES) {
  test(`a buyer sends a list and the shop gets one enquiry, ${width} wide`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width, height });
    // The place the buyer chose, before any page reads it.
    await page.addInitScript((place) => {
      window.localStorage.setItem('buybuild_location_v2', JSON.stringify(place));
    }, PLACE);

    for (const [code, product] of [
      ['SAND-E2E', 'River Sand'],
      ['MSAND-E2E', 'M Sand'],
    ]) {
      await page.goto(`/materials/${code}`);
      await page.getByRole('button', { name: `Add ${product} to your list` }).click();
      await expect(page.getByRole('link', { name: /See your list/ })).toBeVisible();
    }

    // Signing in as a guest keeps the list.
    await signIn(page, digits, name);
    await page.goto('/materials/list');
    await page.reload();

    await page.getByLabel(/How many tons of River Sand/).fill('4');
    await expect(page.getByRole('checkbox', { name: /Unkal Sand Supply/ })).toBeChecked();
    const noSideScroll = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await noSideScroll()).toBe(true);
    await page.getByRole('button', { name: 'Send to 1 shop' }).click();

    await expect(page.getByRole('heading', { name: 'Sent' })).toBeFocused();
    await expect(page.getByText(/River Sand and M Sand|M Sand and River Sand/)).toBeVisible();

    const sellerContext = await browser.newContext();
    const seller = await sellerContext.newPage();
    await signInSeeded(seller, '9800000602', 'Sand Owner');
    await seller.goto('/seller/enquiries');

    const enquiry = seller.getByRole('article', { name: `Enquiry from ${name}` });
    await expect(enquiry).toHaveCount(1);
    await expect(enquiry).toContainText('2 products');
    await expect(enquiry).toContainText('River Sand · 4 ton');
    await enquiry.getByRole('button', { name: 'Mark called' }).click();
    await expect(enquiry).toContainText('Called');

    await sellerContext.close();
  });
}
