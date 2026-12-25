import assert from 'node:assert/strict';
import { test } from 'node:test';

import { UnauthorizedError, UpstreamServiceError } from '../../platform/http/app-error.js';
import { serializeError } from '../../platform/observability/error-serializer.js';
import { sendMsg91Otp, verifyMsg91Otp } from './msg91.client.js';

const PHONE = '+919800000071';

function answering(status: number, body: unknown): typeof fetch {
  return async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => assert.fail('expected a rejection'),
    (error: unknown) => error,
  );
}

test('asks MSG91 for a code that lasts 5 minutes, matching the DLT template text', async () => {
  let requested = '';
  const fakeFetch = (async (url: string) => {
    requested = url;
    return new Response(JSON.stringify({ type: 'success' }));
  }) as unknown as typeof fetch;

  await sendMsg91Otp('+919845012345', 'key', 'tmpl', fakeFetch);

  const params = new URL(requested).searchParams;
  assert.equal(params.get('otp_expiry'), '5');
  // The app's code box takes exactly six digits; MSG91 sends four unless told.
  assert.equal(params.get('otp_length'), '6');
  assert.equal(params.get('template_id'), 'tmpl');
  assert.equal(params.get('mobile'), '919845012345');
});

test('checks a code with GET, the only method MSG91 documents for it', async () => {
  let requested = '';
  let method: string | undefined;
  const fakeFetch = (async (url: string, init?: RequestInit) => {
    requested = url;
    method = init?.method;
    return new Response(JSON.stringify({ type: 'success', message: 'OTP verified success' }));
  }) as unknown as typeof fetch;

  assert.equal(await verifyMsg91Otp(PHONE, '482913', 'key', fakeFetch), PHONE);

  assert.equal(method, 'GET');
  const params = new URL(requested).searchParams;
  assert.equal(params.get('otp'), '482913');
  assert.equal(params.get('mobile'), '919800000071');
});

test('a refused code keeps MSG91’s reason for our log, with long digit runs masked', async () => {
  const error = await rejection(
    verifyMsg91Otp(
      PHONE,
      '482913',
      'key',
      answering(200, { type: 'error', message: 'OTP 482913 not match for 919800000071' }),
    ),
  );

  assert.ok(error instanceof UnauthorizedError);
  assert.equal(error.detail, 'That code is wrong or has expired.', 'the caller is not told why');
  assert.ok(error.cause instanceof Error);
  assert.match(error.cause.message, /HTTP 200, code none: OTP \[digits removed\] not match/);
  assert.doesNotMatch(error.cause.message, /98000|482913/);
});

test('a refusal without a message logs the whole answer, with codes, numbers and keys masked', async () => {
  const error = await rejection(
    verifyMsg91Otp(
      PHONE,
      '482913',
      'key',
      answering(402, {
        status: 'fail',
        code: '402',
        errors: ['Not allowed for 919800000071 with 482913', 'authkey 123456AbCdEf789012GhP1'],
      }),
    ),
  );

  assert.ok(error instanceof UnauthorizedError);
  assert.equal(error.detail, 'That code is wrong or has expired.', 'the caller is not told why');
  assert.ok(error.cause instanceof Error);
  assert.match(error.cause.message, /HTTP 402, code 402: .*"status":"fail".*Not allowed for/);
  assert.doesNotMatch(error.cause.message, /98000|482913|AbCdEf|GhP1/);
});

test('a refused send logs MSG91’s reason, with long digit runs masked', async () => {
  const error = await rejection(
    sendMsg91Otp(
      PHONE,
      'key',
      'tmpl',
      answering(200, {
        type: 'error',
        code: '301',
        message: 'Insufficient balance for 919800000071, +91 98000-00071, otp 482913',
      }),
    ),
  );

  assert.ok(error instanceof UpstreamServiceError);
  assert.equal(error.detail, 'Could not send a code just now', 'the caller is not told why');
  const logged = JSON.stringify(serializeError(error));
  assert.match(logged, /HTTP 200, code 301: Insufficient balance/);
  assert.doesNotMatch(logged, /98000|00071|482913/);
});

test('a wrong or expired code, or a refusal we do not know, reads as a wrong code', async () => {
  const refusals: [number, unknown][] = [
    [200, { type: 'error', message: 'OTP not match' }],
    [200, { type: 'error', message: 'OTP expired' }],
    [400, { type: 'error', message: 'Something new' }],
  ];
  for (const [status, body] of refusals) {
    await assert.rejects(
      verifyMsg91Otp(PHONE, '000000', 'key', answering(status, body)),
      UnauthorizedError,
    );
  }
});

test('MSG91 being down or refusing our auth key is not a wrong code', async () => {
  const faults: [number, unknown][] = [
    [401, { type: 'error', code: '201', message: 'Invalid authkey' }],
    [500, { type: 'error', message: 'Server error' }],
    [503, '<html>Unavailable</html>'],
  ];
  for (const [status, body] of faults) {
    const error = await rejection(verifyMsg91Otp(PHONE, '482913', 'key', answering(status, body)));
    assert.ok(error instanceof UpstreamServiceError, `HTTP ${status}`);
    assert.match(JSON.stringify(serializeError(error)), new RegExp(`HTTP ${status}`));
  }
});
