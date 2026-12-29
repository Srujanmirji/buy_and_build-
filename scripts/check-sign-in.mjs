/**
 * Fails when a visitor could not be sent a sign-in code: the sign-in page does
 * not show its form, or a request from it does not get through to the server.
 *
 *   node scripts/check-sign-in.mjs https://the-website
 *
 * It never sends a text. Nothing is typed or clicked. The page asks
 * /v1/auth/otp/send for a number that is not an Indian mobile, which the server
 * refuses before it records, texts or pays for anything, and the check wants
 * exactly that refusal: it shows that page, proxy and server are joined. A
 * server not set up to send codes answers OTP_SENDER_UNCONFIGURED before it
 * looks at the number, and a sign-in limit on the runner's address answers 429
 * before that; both fail the check. It cannot see an expired SMS template or an
 * empty SMS balance. It uses no secret, and prints none.
 *
 * It looks up to three times, 20 seconds apart, and fails only if all three do:
 * the website is briefly away while a deploy switches over.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

/** The path apps/web/src/shared/api/otp-auth.api.ts asks for a code. */
export const SEND_PATH = '/v1/auth/otp/send';
/** Long enough for the request's shape, and no Indian mobile starts with 0. */
export const REFUSED_PHONE = '0000000000';

/** What is wrong with signing in at `webUrl`; empty when nothing was found. */
export async function checkSignIn(webUrl, { waitMs = 20_000 } = {}) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();

    const response = await page.goto(new URL('/auth', webUrl).href, { timeout: waitMs * 2 });
    if (!response?.ok()) return [`The sign-in page answered ${response?.status()}.`];
    try {
      await page.getByLabel(/mobile number/i).waitFor({ timeout: waitMs });
    } catch {
      return ['The sign-in page shows no mobile number field.'];
    }

    // Asked from inside the page, so its own security policy applies.
    const answer = await page.evaluate(
      async ([path, phone, limit]) => {
        try {
          const reply = await fetch(path, {
            body: JSON.stringify({ phone }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            signal: AbortSignal.timeout(limit),
          });
          const problem = await reply.json().catch(() => null);
          return { status: reply.status, code: problem?.code };
        } catch {
          return null;
        }
      },
      [SEND_PATH, REFUSED_PHONE, waitMs],
    );

    if (!answer) return ['The sign-in page could not reach the server to ask for a code.'];
    if (answer.status === 400 && answer.code === 'PHONE_NOT_SUPPORTED') return [];
    const got = [answer.status, answer.code].filter(Boolean).join(' ');
    return [`Asking for a code answered ${got}, not 400 PHONE_NOT_SUPPORTED.`];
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
  else process.stdout.write('The sign-in page can ask the server for a code.\n');
}
