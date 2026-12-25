import { expect, type Page } from '@playwright/test';

/**
 * Lists a plumbing business from Hubballi through the real form, for whoever is
 * signed in on this page, and answers with the address of its public page.
 */
export async function listBusiness(page: Page, name: string): Promise<string> {
  await page.goto('/services/list-your-business');
  await page.getByRole('button', { name: 'Construction Workers' }).click();
  // The trade cards close once one is picked, so the choice is read back in words.
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: 'Plumber' }) })
    .click();
  await expect(page.getByText('Main service Plumber')).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('City', { exact: true }).fill('Hubballi');
  await page.getByLabel('Pincode', { exact: true }).fill('580020');
  await page.getByLabel('Years of experience').selectOption('5');
  await page.getByLabel('Languages you speak').selectOption({ index: 1 });
  await page.getByRole('checkbox', { name: /confirm/i }).check();
  await page.getByRole('button', { name: 'Publish service profile' }).click();

  await expect(page.getByRole('heading', { name: /profile is ready/ })).toBeVisible();
  const href = await page.getByRole('link', { name: 'View my profile' }).getAttribute('href');
  expect(href).toMatch(/^\/services\/SRV-/);
  return href!;
}
