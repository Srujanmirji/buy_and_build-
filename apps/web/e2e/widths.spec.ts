import { expect, test } from '@playwright/test';

import { declineCookies } from './session';

/** At tablet and laptop widths no main page scrolls sideways. */
const LISTING = { path: '/properties/PROP-2026-000901', title: '2 BHK near Vidyanagar' };

const PAGES = [
  ['home', '/', null],
  ['search', '/properties/search?city=Hubballi&tab=rent', LISTING.title],
  ['property', LISTING.path, LISTING.title],
  ['materials', '/materials', null],
  ['services', '/services', null],
  ['sign-in', '/auth', null],
] as const;

for (const width of [768, 1280]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [name, path, ready] of PAGES) {
      test(`the ${name} page does not scroll sideways`, async ({ page }) => {
        await page.goto(path);
        await declineCookies(page);
        if (ready) await expect(page.getByText(ready).first()).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
        await page.waitForLoadState('networkidle');

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  });
}
