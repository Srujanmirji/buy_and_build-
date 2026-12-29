// Needs Chromium, so it runs in CI's e2e job and not with the other script tests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { checkSignIn, REFUSED_PHONE, SEND_PATH, untilItPasses } from './check-sign-in.mjs';

const FIELD = '<label for="phone">Mobile number</label><input id="phone">';
const OWN_ORIGIN_ONLY = "connect-src 'self'";
const REFUSAL = { status: 400, body: { code: 'PHONE_NOT_SUPPORTED' } };

let server;
let origin;
let page;
let seen;

before(async () => {
  server = createServer(async (request, response) => {
    if (request.method === 'POST') {
      let sent = '';
      for await (const chunk of request) sent += chunk;
      seen.push(`${request.method} ${request.url} ${sent}`);
      // Never answering is one of the faults the check has to see.
      if (page.send === null) return;
      response.writeHead(page.send.status, { 'content-type': 'application/problem+json' });
      response.end(JSON.stringify(page.send.body));
      return;
    }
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
after(() => {
  server.closeAllConnections();
  server.close();
});

/** The check against a stand-in site, whose server answers a request for a code with `send`. */
async function check({
  status = 200,
  policy = OWN_ORIGIN_ONLY,
  body = FIELD,
  send = REFUSAL,
} = {}) {
  page = { status, policy, body, send };
  seen = [];
  return checkSignIn(origin, { waitMs: 1_000 });
}

test('a working page passes, and only asks for a number the server refuses', async () => {
  assert.deepEqual(await check(), []);
  assert.deepEqual(
    seen.filter((request) => request !== 'GET /favicon.ico'),
    ['GET /auth', `POST ${SEND_PATH} {"phone":"${REFUSED_PHONE}"}`],
  );
});

test('a security policy that blocks the request fails', async () => {
  const problems = await check({ policy: "connect-src 'none'" });
  assert.match(problems.join(), /could not reach the server/);
});

test('a server that never answers fails', async () => {
  assert.match((await check({ send: null })).join(), /could not reach the server/);
});

test('a server that is not set up to send codes fails', async () => {
  const send = { status: 503, body: { code: 'OTP_SENDER_UNCONFIGURED' } };
  assert.match((await check({ send })).join(), /503 OTP_SENDER_UNCONFIGURED/);
});

test('any other answer fails, an accepted number included', async () => {
  const accepted = { status: 200, body: { allowed: true } };
  assert.match((await check({ send: accepted })).join(), /answered 200/);
  assert.match((await check({ send: { status: 404, body: {} } })).join(), /answered 404/);
});

test('a page without the sign-in form fails', async () => {
  assert.match((await check({ body: '<p>Sorry</p>' })).join(), /mobile number/);
});

test('an error page fails', async () => {
  assert.match((await check({ status: 500 })).join(), /answered 500/);
});

test('one bad moment, such as a deploy switching over, is not a failure', async () => {
  const answers = [{ status: 502 }, { send: null }, {}];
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

test('the path checked is the one the website asks', () => {
  const source = readFileSync(
    new URL('../apps/web/src/shared/api/otp-auth.api.ts', import.meta.url),
    'utf8',
  );
  assert.ok(source.includes(`'${SEND_PATH}'`));
});
