import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sendMsg91Otp } from './msg91.client.js';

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
