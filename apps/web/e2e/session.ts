import { expect, type Page } from '@playwright/test';

import { stubMsg91 } from './msg91';

/** Turns the cookie banner down, the way a visitor who wants only essentials would. */
export async function declineCookies(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Reject optional' }).click();
}

/**
 * Signs a new number in through the sign-in page and onboarding, as a person
 * would. Each test passes its own number, so no test inherits another's state.
 */
export async function signIn(page: Page, digits: string, name: string): Promise<void> {
  await stubMsg91(page);
  await page.goto('/auth');
  await declineCookies(page);
  await page.getByLabel(/mobile number/i).fill(digits);
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Digit 1').pressSequentially('123456');

  await expect(page).toHaveURL(/mode=onboarding/);
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Pincode').fill('580020');
  await expect(page.getByText('Hubballi, Karnataka')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page).not.toHaveURL(/\/auth/);
}

/**
 * Signs in a number the seed already created (e2e-database.mjs). The first time
 * it goes through onboarding; on a retry it does not, because the first attempt
 * finished it, so this waits for either and only fills the form when asked.
 */
export async function signInSeeded(page: Page, digits: string, name: string): Promise<void> {
  await stubMsg91(page);
  await page.goto('/auth');
  await declineCookies(page);
  await page.getByLabel(/mobile number/i).fill(digits);
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Digit 1').pressSequentially('123456');

  await page.waitForURL((url) => url.searchParams.get('mode') === 'onboarding' || !url.pathname.startsWith('/auth'));
  if (new URL(page.url()).searchParams.get('mode') === 'onboarding') {
    await page.getByLabel('Full name').fill(name);
    await page.getByLabel('Pincode').fill('580020');
    await expect(page.getByText('Hubballi, Karnataka')).toBeVisible();
    await page.getByRole('button', { name: 'Save and continue' }).click();
  }
  await expect(page).not.toHaveURL(/\/auth/);
}
