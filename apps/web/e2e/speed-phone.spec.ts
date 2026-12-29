import { expect, test, type Page } from '@playwright/test';

import { declineCookies } from './session';

/**
 * The speed budget, on a phone screen (the name puts it in the phone projects in
 * playwright.config.ts): how late the largest content paints, how much the page
 * jumps, and how much of our JavaScript and CSS it downloads.
 *
 * To change a limit, edit LIMITS. The byte limits are the gzipped size of the
 * files `react-router build` lists for that route, plus about 15%: raise one only
 * for growth you meant.
 */
const LIMITS = {
  lcpMs: 6_000, // generous: a shared CI runner is slow
  cls: 0.1,
  bytes: { home: 270_000, search: 325_000, property: 335_000 },
};

const SEARCH = '/properties/search?city=Hubballi&tab=rent';
const TITLE = '2 BHK near Vidyanagar';
const PAGES = [
  { name: 'home', path: '/', ready: null },
  { name: 'search', path: SEARCH, ready: TITLE },
  { name: 'property', path: '/properties/PROP-2026-000901', ready: TITLE },
] as const;

type Speed = { lcp: number; cls: number; longestTask: number };
type Measured = Window & { speed: Speed };

/** Starts the observers before the page's own code runs. */
async function watchSpeed(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const speed = { lcp: 0, cls: 0, longestTask: 0 };
    (window as unknown as Measured).speed = speed;
    const observe = (type: string, each: (entry: PerformanceEntry) => void) =>
      new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({
        type,
        buffered: true,
      });
    observe('largest-contentful-paint', (entry) => {
      speed.lcp = entry.startTime;
    });
    // Every shift added up, which is never less than the browser's own windowed score.
    observe('layout-shift', (entry) => {
      const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
      if (!shift.hadRecentInput) speed.cls += shift.value;
    });
    observe('longtask', (entry) => {
      speed.longestTask = Math.max(speed.longestTask, entry.duration);
    });
  });
}

async function open(page: Page, path: string, ready: string | null): Promise<void> {
  await page.goto(path);
  if (ready) await expect(page.getByText(ready).first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
  await page.waitForLoadState('networkidle');
}

const readSpeed = (page: Page) => page.evaluate(() => (window as unknown as Measured).speed);

test.describe('speed budget', () => {
  // Safari reports neither layout shifts nor long tasks.
  test.skip(({ browserName }) => browserName !== 'chromium', 'measured once, in Chrome');

  for (const { name, path, ready } of PAGES) {
    test(`the ${name} page stays within its speed budget`, async ({ page }, testInfo) => {
      await watchSpeed(page);
      await open(page, path, ready);

      const { lcp, cls } = await readSpeed(page);
      // As sent over the network, from this site only, each file once.
      const bytes = await page.evaluate(() => {
        const sizes = new Map<string, number>();
        for (const entry of performance.getEntriesByType(
          'resource',
        ) as PerformanceResourceTiming[]) {
          const url = new URL(entry.name);
          if (url.origin === location.origin && /\.(js|css)$/.test(url.pathname))
            sizes.set(url.href, Math.max(sizes.get(url.href) ?? 0, entry.encodedBodySize));
        }
        return [...sizes.values()].reduce((total, size) => total + size, 0);
      });
      const measured = `LCP ${Math.round(lcp)} ms, CLS ${cls.toFixed(3)}, JS+CSS ${bytes} bytes`;
      testInfo.annotations.push({ type: 'speed', description: measured });
      process.stdout.write(`speed, ${name}: ${measured}\n`);

      // Nothing measured must not read as fast.
      expect(lcp).toBeGreaterThan(0);
      expect(bytes).toBeGreaterThan(50_000);

      expect(lcp).toBeLessThanOrEqual(LIMITS.lcpMs);
      expect(cls).toBeLessThanOrEqual(LIMITS.cls);
      expect(bytes).toBeLessThanOrEqual(LIMITS.bytes[name]);
    });
  }

  test('the longest task while scrolling search is written down', async ({ page }, testInfo) => {
    await watchSpeed(page);
    await open(page, SEARCH, TITLE);
    await declineCookies(page);
    // Only what scrolling causes, not what loading did.
    await page.evaluate(() => {
      (window as unknown as Measured).speed.longestTask = 0;
    });
    for (let step = 0; step < 10; step += 1) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight / 2));
      await page.waitForTimeout(100);
    }

    const { longestTask } = await readSpeed(page);
    // Recorded, not judged. Chrome reports only tasks of 50 ms or more.
    const measured = `longest task while scrolling search: ${Math.round(longestTask)} ms`;
    testInfo.annotations.push({ type: 'speed', description: measured });
    process.stdout.write(`speed, ${measured}\n`);
  });
});
