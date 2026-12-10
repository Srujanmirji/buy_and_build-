import assert from 'node:assert/strict';
import test from 'node:test';

import { hasContactDetails, scrubContactDetails } from '@buybuild/contracts/contact-details';

/**
 * The scrubber blanks what the checker refuses, so free text that reaches the
 * public — a package, a quote, a message — cannot carry a number past the
 * reveal gate. Its own codes are not contact details and stay readable.
 */
test('the scrubber removes every way of writing a number, an email or a link', () => {
  for (const text of [
    'Call 984 501 2345 today',
    'Call +91 (984) 501-2345 today',
    'Office (0836) 2345678',
    'Mail ramesh.k@gmail.com',
    'Message wa.me/919845012345',
    'Ring 98450-12345 or 9845012345',
  ]) {
    const scrubbed = scrubContactDetails(text);
    assert.equal(hasContactDetails(scrubbed), false, `${text} -> ${scrubbed}`);
    assert.ok(!/\d{3}/.test(scrubbed), `${text} kept digits: ${scrubbed}`);
    assert.ok(scrubbed.includes('[contact details removed]'), scrubbed);
  }
});

test('ordinary text and the platform’s own codes are kept', () => {
  for (const text of [
    'Shop No 12, Vidyanagar',
    'Rs 1,500 per visit',
    'Your order BNB-2026-482913 is on its way',
    'See PROP-2026-000777 and SRV-2026-000777',
  ]) {
    assert.equal(scrubContactDetails(text), text);
  }
});

test('a number next to a platform code is still removed', () => {
  assert.equal(
    scrubContactDetails('Order BNB-2026-482913, call 9845012345'),
    'Order BNB-2026-482913, call [contact details removed]',
  );
});

test('the checker answers the same way every time on the same text', () => {
  // A shared global regex keeps lastIndex between calls and would alternate.
  const text = 'Call 9845012345';
  assert.equal(hasContactDetails(text), true);
  assert.equal(hasContactDetails(text), true);
  scrubContactDetails(text);
  assert.equal(hasContactDetails(text), true);
});

test('a number that runs on from a code is not hidden by the code', () => {
  for (const text of ['Ref SRV-2026-098450 12345', 'Ref BNB-2026-198450-12345']) {
    const scrubbed = scrubContactDetails(text);
    assert.ok(!scrubbed.replace(/\D/g, '').includes('9845012345'), `${text} -> ${scrubbed}`);
  }
});

test('every kind of platform code, and qualifications, are kept', () => {
  for (const text of [
    'Project PRJ-2026-482913 tower B',
    'Ticket BNB-HELP-2026-123456',
    'Seller BNB-SELLER-2026-123456 and agent BNB-AGENT-2026-123456',
    'order bnb-2026-482913',
    'B.Com, FCA',
    'M.Com, CA Inter',
    'Ph.D. Structural Engineering, IIT Bombay',
  ]) {
    assert.equal(scrubContactDetails(text), text);
  }
});
