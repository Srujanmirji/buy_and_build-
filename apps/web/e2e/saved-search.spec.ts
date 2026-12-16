import { expect, test } from '@playwright/test';

import { signIn } from './session';

const SAVED_SEARCHES = '/v1/listings/saved-searches';
const LABEL = 'Properties to rent in Hubballi';

test('a signed-in buyer saves a search, finds it in the account, and removes it', async ({ page }, testInfo) => {
  await signIn(page, `980000071${testInfo.retry}`, 'Sunil Searcher');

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
