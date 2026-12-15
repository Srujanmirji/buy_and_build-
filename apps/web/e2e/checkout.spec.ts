import { expect, test } from '@playwright/test';

import { signIn } from './session';

// The launch configuration has no cart (playwright.config.ts, LAUNCH_CONFIG).
test.skip(process.env.LAUNCH_CONFIG === '1', 'the cart is hidden at launch');

test('a product added from its page is ordered for cash on delivery', async ({ page }) => {
  await signIn(page, '9800000401', 'Asha Buyer');

  await page.goto('/materials/CEM-E2E');
  await page.getByRole('button', { name: 'Add to Order' }).click();
  await page.goto('/checkout');
  // By label: the cart has a line per seller's offer, so the field is keyed by
  // offer rather than by product code.
  await expect(page.getByLabel('Quantity for OPC 53 Grade Cement')).toHaveValue('1');

  await page.getByLabel('Name on site').fill('Asha Buyer');
  await page.getByLabel('Mobile number').fill('9800000401');
  await page.getByLabel('Pincode').fill('580020');
  await page.getByLabel('Site address').fill('12 Station Road, Vidyanagar');
  await page.getByRole('button', { name: 'Place order' }).click();

  await expect(page.getByText('Order placed')).toBeVisible();
  await expect(page.getByText(/Your order reference is BNB-\d{4}-\d+/)).toBeVisible();
  // No Cashfree keys in this run, so nothing may claim a payment was taken.
  await expect(page.getByText('No payment has been taken.')).toBeVisible();
});
