/**
 * Fails when a visitor could not be sent a sign-in code: the sign-in page does
 * not show its form, or MSG91's widget script cannot load on it.
 *
 *   node scripts/check-sign-in.mjs https://the-website
 *
 * It never sends a text. Nothing is typed or clicked, and the widget is loaded
 * but never started. So it cannot see a wrong widget id, an expired SMS
 * template or an empty SMS balance. It uses no secret, and prints none.
 *
 * It looks up to three times, 20 seconds apart, and fails only if all three do:
 * the website is briefly away while a deploy switches over.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

/** The address apps/web/src/shared/api/otp-auth.api.ts loads it from. */
export const MSG91_SCRIPT_URL = 'https://verify.msg91.com/otp-provider.js';

/** What is wrong with signing in at `webUrl`; empty when nothing was found. */
export async function checkSignIn(webUrl, { prepare, waitMs = 20_000 } = {}) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await prepare?.(context);
    const page = await context.newPage();

    const response = await page.goto(new URL('/auth', webUrl).href, { timeout: waitMs * 2 });
    if (!response?.ok()) return [`The sign-in page answered ${response?.status()}.`];
    try {
      await page.getByLabel(/mobile number/i).waitFor({ timeout: waitMs });
    } catch {
      return ['The sign-in page shows no mobile number field.'];
    }

    // Added the way the website adds it, so the page's own security policy applies.
    const result = await page.evaluate(
      ([src, limit]) =>
        new Promise((resolve) => {
          let blocked = false;
          document.addEventListener('securitypolicyviolation', (event) => {
            blocked ||= event.blockedURI.startsWith(new URL(src).origin);
          });
          const finish = (outcome) => setTimeout(() => resolve(blocked ? 'blocked' : outcome), 100);
          const script = document.createElement('script');
          script.onload = () =>
            finish(typeof window.initSendOTP === 'function' ? 'ready' : 'empty');
          script.onerror = () => finish('failed');
          setTimeout(() => finish('failed'), limit);
          script.src = src;
          document.head.append(script);
        }),
      [MSG91_SCRIPT_URL, waitMs],
    );

    const problems = {
      ready: [],
      blocked: ["The page's security policy blocked verify.msg91.com."],
      failed: ["MSG91's widget script did not load."],
      empty: ["MSG91's script loaded, but offers no initSendOTP to start it with."],
    };
    return problems[result];
  } finally {
    await browser.close();
  }
}

/** What `check` finds wrong at its last look: it stops at the first look that finds nothing. */
export async function untilItPasses(check, { looks = 3, waitMs = 20_000 } = {}) {
  let problems = [];
  for (let look = 1; look <= looks; look += 1) {
    try {
      problems = await check();
    } catch (error) {
      // The first line only: Playwright puts its call log under it.
      problems = [`The check could not finish: ${error.message.split('\n')[0]}`];
    }
    if (problems.length === 0) return [];
    process.stdout.write(`Look ${look} of ${looks}: ${problems.join(' ')}\n`);
    if (look < looks) await sleep(waitMs);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , webUrl] = process.argv;
  if (!webUrl) throw new Error('Usage: check-sign-in.mjs <website-url>');
  const problems = await untilItPasses(() => checkSignIn(webUrl));
  for (const problem of problems) process.stdout.write(`::error::${problem}\n`);
  if (problems.length > 0) process.exitCode = 1;
  else process.stdout.write('The sign-in page is ready to ask MSG91 for a code.\n');
}
