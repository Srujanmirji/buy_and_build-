import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

import { declineCookies, signIn } from './session';

/**
 * On a phone: sign-in, search, reveal and enquiry, and text a person can read.
 * Only the phone projects in playwright.config.ts run this file.
 */
const LISTING = {
  path: '/properties/PROP-2026-000901',
  title: '2 BHK near Vidyanagar',
  phone: '+919800000201',
};
const SEARCH = '/properties/search?city=Hubballi&tab=rent';
const BUILDER = { path: '/properties/builders/e2e-builders', name: 'Hubli Homes Builders' };

test('a buyer on a phone signs in, searches, reveals a number and sends an enquiry', async ({
  page,
}, testInfo) => {
  // A number of this project's and this attempt's own: onboarding happens once.
  const project = testInfo.project.name === 'phone-webkit' ? 2 : 1;
  await signIn(page, `98000008${testInfo.retry}${project}`, 'Nisha Phone');

  await page.goto(SEARCH);
  await page.getByRole('link', { name: LISTING.title, exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: LISTING.title })).toBeVisible();

  expect(await page.content()).not.toContain(LISTING.phone);
  await page.getByRole('button', { name: 'Reveal contact number' }).click();
  await expect(page.getByText(LISTING.phone)).toBeVisible();

  await page.goto(BUILDER.path);
  await page.getByLabel('Your question').fill('Can I visit the 2 BHK units on Saturday?');
  await page.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Enquiry sent' })).toBeVisible();
});

/** Every text on the page that is too pale for its background, with the measured colours. */
async function paleText(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  const { violations } = await page.evaluate(() =>
    (window as unknown as { axe: typeof axe }).axe.run(document, {
      runOnly: { type: 'rule', values: ['color-contrast'] },
    }),
  );
  return violations
    .flatMap((violation) => violation.nodes)
    .map((node) => `${node.target.join(' ')}: ${node.any[0]?.message ?? node.failureSummary}`);
}

test.describe('text contrast', () => {
  // Measured in Chrome only: the colours are the same stylesheet in both.
  test.skip(({ browserName }) => browserName !== 'chromium', 'measured once, in Chrome');
  // A heading halfway through fading in would read as pale.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const [name, path, ready] of [
    ['home', '/', null],
    ['search', SEARCH, LISTING.title],
    ['listing', LISTING.path, LISTING.title],
    ['sign-in', '/auth', null],
  ] as const) {
    test(`the ${name} page has no text too pale to read`, async ({ page }) => {
      await page.goto(path);
      await declineCookies(page);
      if (ready) await expect(page.getByText(ready).first()).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');

      expect(await paleText(page)).toEqual([]);
    });
  }
});

test.describe('tap targets', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  for (const path of ['/', '/materials', '/services', '/support', '/auth', '/seller']) {
    test(`every button and field on ${path} is at least 44 px high`, async ({ page }) => {
      await page.goto(path);
      await declineCookies(page);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
      await page.waitForLoadState('networkidle');

      const small = await page.locator('main').evaluate((main) =>
        [...main.querySelectorAll('button, select, input:not([type="hidden"])')].flatMap(
          (control) => {
            // A tick box is pressed through its label.
            const target = control.matches('[type="checkbox"], [type="radio"]')
              ? (control.closest('label') ?? control)
              : control;
            const { width, height } = target.getBoundingClientRect();
            const isHidden = !target.checkVisibility() || width <= 1 || height <= 1;
            // Half a pixel of rounding is not a smaller target.
            return isHidden || height >= 43.5
              ? []
              : [`${control.outerHTML.slice(0, 120)} is ${height}px`];
          },
        ),
      );

      expect(small).toEqual([]);
    });
  }
});
