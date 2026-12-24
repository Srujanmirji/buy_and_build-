// Needs Chromium, so it runs in CI's e2e job and not with the other script tests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { checkSignIn, MSG91_SCRIPT_URL, untilItPasses } from './check-sign-in.mjs';

const FIELD = '<label for="phone">Mobile number</label><input id="phone">';
const ALLOWS_MSG91 = "script-src 'self' https://verify.msg91.com";

let server;
let origin;
let page;
let seen;

before(async () => {
  server = createServer((request, response) => {
    seen.push(`${request.method} ${request.url}`);
    response.writeHead(page.status, {
      'content-type': 'text/html',
      'content-security-policy': page.policy,
    });
    response.end(`<!doctype html><title>Sign in</title>${page.body}`);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/** The check against a stand-in site, with `script` served as MSG91's. */
async function check({ status = 200, policy = ALLOWS_MSG91, body = FIELD, script } = {}) {
  page = { status, policy, body };
  seen = [];
  return checkSignIn(origin, {
    waitMs: 1_000,
    prepare: (context) =>
      context.route(MSG91_SCRIPT_URL, (route) =>
        script === null
          ? route.abort()
          : route.fulfill({
              contentType: 'text/javascript',
              // Calling it is how a text would get sent, so a call is reported.
              body: script ?? `window.initSendOTP = () => fetch('${origin}/called');`,
            }),
      ),
  });
}

test('a working page passes, and nothing is filled in, sent or started', async () => {
  assert.deepEqual(await check(), []);
  assert.deepEqual(
    seen.filter((request) => request !== 'GET /favicon.ico'),
    ['GET /auth'],
  );
});

test('a security policy that blocks the widget fails', async () => {
  const problems = await check({ policy: "script-src 'self'" });
  assert.match(problems.join(), /security policy blocked verify\.msg91\.com/);
});

test('a widget script that does not load fails', async () => {
  assert.match((await check({ script: null })).join(), /did not load/);
});

test('a widget script that offers nothing to start fails', async () => {
  assert.match((await check({ script: '' })).join(), /initSendOTP/);
});

test('a page without the sign-in form fails', async () => {
  assert.match((await check({ body: '<p>Sorry</p>' })).join(), /mobile number/);
});

test('an error page fails', async () => {
  assert.match((await check({ status: 500 })).join(), /answered 500/);
});

test('one bad moment, such as a deploy switching over, is not a failure', async () => {
  const answers = [{ status: 502 }, { script: null }, {}];
  let asked = 0;
  assert.deepEqual(await untilItPasses(() => check(answers[asked++]), { waitMs: 0 }), []);
  assert.equal(asked, 3);
});

test('a fault that lasts is one, after three looks, and a check that throws counts as a look', async () => {
  let asked = 0;
  const problems = await untilItPasses(
    async () => {
      asked += 1;
      if (asked < 3) throw new Error('net::ERR_CONNECTION_REFUSED');
      return ['The sign-in page answered 500.'];
    },
    { waitMs: 0 },
  );
  assert.deepEqual(problems, ['The sign-in page answered 500.']);
  assert.equal(asked, 3);

  const unreachable = async () => {
    throw new Error('net::ERR_CONNECTION_REFUSED');
  };
  assert.deepEqual(await untilItPasses(unreachable, { waitMs: 0 }), [
    'The check could not finish: net::ERR_CONNECTION_REFUSED',
  ]);
});

test('the script checked is the one the website loads', () => {
  const source = readFileSync(
    new URL('../apps/web/src/shared/api/otp-auth.api.ts', import.meta.url),
    'utf8',
  );
  assert.ok(source.includes(`'${MSG91_SCRIPT_URL}'`));
});
