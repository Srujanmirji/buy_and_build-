import assert from 'node:assert/strict';
import test from 'node:test';

import { SESSION_COOKIE, readSessionToken } from './session-cookie.js';

/** The shape readSessionToken needs from an Express request. */
function request(headers: Record<string, string>) {
  return { get: (name: string) => headers[name.toLowerCase()] };
}

test('reads a bearer token from the Authorization header', async () => {
  assert.equal(readSessionToken(request({ authorization: 'Bearer abc123' })), 'abc123');
});

test('accepts the scheme in any case, as the spec requires', async () => {
  assert.equal(readSessionToken(request({ authorization: 'bearer abc123' })), 'abc123');
  assert.equal(readSessionToken(request({ authorization: 'BEARER abc123' })), 'abc123');
});

test('still reads the cookie when there is no header', async () => {
  assert.equal(
    readSessionToken(request({ cookie: `${SESSION_COOKIE}=fromcookie` })),
    'fromcookie',
  );
});

test('an explicit header wins over a cookie the browser attached on its own', async () => {
  assert.equal(
    readSessionToken(
      request({ authorization: 'Bearer fromheader', cookie: `${SESSION_COOKIE}=fromcookie` }),
    ),
    'fromheader',
  );
});

test('ignores an Authorization scheme it does not speak', async () => {
  // Basic auth against this endpoint is not a session, and treating the
  // base64 blob as a token would send it to the session lookup.
  for (const header of ['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer ', 'abc123']) {
    assert.equal(readSessionToken(request({ authorization: header })), undefined, header);
  }
});

test('falls back to the cookie when the header carries another scheme', async () => {
  assert.equal(
    readSessionToken(
      request({ authorization: 'Basic dXNlcjpwYXNz', cookie: `${SESSION_COOKIE}=fromcookie` }),
    ),
    'fromcookie',
  );
});

test('no header and no cookie is nobody, not an empty token', async () => {
  assert.equal(readSessionToken(request({})), undefined);
});

test('a cookie that cannot be decoded is no session, and does not hide a good one', async () => {
  assert.equal(readSessionToken(request({ cookie: `${SESSION_COOKIE}=%E0%A4%A` })), undefined);
  assert.equal(
    readSessionToken(request({ cookie: `${SESSION_COOKIE}=%E0%A4%A; ${SESSION_COOKIE}=good` })),
    'good',
  );
});
