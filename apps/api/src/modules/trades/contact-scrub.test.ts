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

/** Ways people have written a number, an address or a handle to get past the check. */
const REFUSED = [
  'Owner direct 98450/12345',
  '98450_12345',
  '98450,12345',
  '98450 / 12345',
  '(98450) [12345]',
  '+91-98450+12345',
  '\uFF19\uFF18\uFF14\uFF15\uFF10\uFF11\uFF12\uFF13\uFF14\uFF15',
  '\u096F\u096E\u096A\u096B\u0966\u0967\u0968\u0969\u096A\u096B',
  '9845O12345',
  '98450l2345',
  '98\u200B450\u200B12345',
  'nine eight four five zero one two three four five',
  'nine 8 four 5 zero 1 two 3 four 5',
  'rahul at gmail dot com',
  'rahul (at) gmail (dot) com',
  'rahul[at]gmail[dot]com',
  'rahul@gmail',
  't.me/rahul99',
  'wa.me/919845012345',
  'Telegram me',
  'watsapp me',
  'insta: @rahul.homes',
  'DM @rahul_homes',
  '@rahul.homes on insta',
  'Possession 31-03-2027 9845012345',
  '\u20B998,45,012 345',
  '9,84,50,12,345',
  'PRM/KA/RERA/98450/12345',
  'Budget 8500000',
  'Office (0836) 2345678',
  'Owner P98450123456',
  'ref98450123456',
  'x19845012345',
  'P99000012345',
  '984501 2345',
  '984501/2345',
  '98450-12345 sq ft',
  // Any number of separators, and the dashes, dots and keycaps autocorrect makes.
  '98450     12345',
  '98450-----12345',
  '98450 - - - - - 12345',
  '98450 .  .  . 12345',
  '98450\n\n\n\n\n12345',
  '98450\u201312345',
  '98450 \u2014 12345',
  '98450\u00B712345',
  '98450\u202212345',
  '9\uFE0F\u20E38\uFE0F\u20E34\uFE0F\u20E35\uFE0F\u20E30\uFE0F\u20E31\uFE0F\u20E32\uFE0F\u20E33\uFE0F\u20E34\uFE0F\u20E35\uFE0F\u20E3',
  '98450\u000112345',
  'Call 9845 O 12345',
  'nine, eight, four, five, zero, one, two, three, four, five',
  'Units 101, 98450, 12345',
  // Addresses written out with spaces, and the links that hide one.
  'rahul @ gmail . com',
  'rahul @ gmail',
  'rahul at the rate gmail dot com',
  'rahulhomes dot in',
  'rahulhomes (dot) com',
  'see bit.ly/rahulhomes',
  'linktr.ee/rahulhomes',
];

/** What listings and profiles say that only looks like a number. */
const KEPT = [
  '2 BHK at \u20B965,00,000',
  'Asking \u20B985,00,000/-',
  'Price 85,00,000, 3 BHK, 2 bath',
  '\u20B91,20,00,000 negotiable',
  'Valued at 1,250,000',
  'Possession 31-03-2027',
  'Possession by 31/03/2027',
  'Available from 2027-01-15',
  'Built 2019-2020',
  '1450 sq ft built-up, 1200 sq ft carpet',
  'Plot 30x40, 2 floors',
  'Vidyanagar, Hubballi 580029',
  'RERA No. PRM/KA/RERA/1251/309/PR/171015/000123',
  'MahaRERA P52100012345',
  'Oh, one of the best views in town',
  'Located at Vidyanagar near the temple',
  'Follow the main road to the temple',
  'Opp. Sri Ganesh temple, 2nd cross',
  'Tower B, 14th floor',
  'Hubballi 580029, 2 BHK',
  '580029. 2 km from the bus stand',
  'Koramangala 560034, HSR Layout 560102',
  '1200-1500 sq ft',
  '1200/1500 sq ft plots',
  // Lists of numbers, which a number's separators also join.
  'Survey No. 123/4, 125/6',
  'Sy. No. 45/2A, 46/1, 47',
  'Plot 1234/5678 sy no 45',
  'Rs 12,000 / 15,000 / 18,000',
  'Rent 65,000 / 70,000',
  'Sizes 1200, 1350, 1500 sq ft',
  'Units: 101, 102, 103, 104, 105',
  'Flats 1, 2, 3, 4, 5, 6, 7 available',
  'Rent 15000 + 2000 maintenance',
  'Rent 18,000 + 2,000 maintenance',
  'RERA No. PRM/KA/RERA/1251/446/PR/070119/002293',
  // Words around an "at" or an "@" that are not an address.
  '2 BHK flat at Koramangala. In the heart of the city',
  'Flat @ Live Oak Apartments',
  '3 BHK @ 85 L',
  'ABC Builders Pvt. Co. Ltd',
];

const STANDARDS_AND_CODES = [
  'ISO/IEC 17025:2017',
  'ISO/IEC 27001:2022',
  'ISO 22000:2018',
  'ISO 9001-2015',
  'ISO:9001:2015',
  'ISO 9001:2015, ISO 14001:2015, ISO 45001:2018 certified',
  'IS 456:2000',
  'IS:456-2000',
  'IS 1786:2008 Fe 550D',
  'IS 1489:2015',
  'IS 456:2000, IS 1786:2008 and IS 1893:2016',
  'P52100012345',
  'A51900012345',
  'P02400001234',
  'RERA ID P52100012345',
  'RERA approved (P52100012345)',
];

test('the standards builders name, and RERA numbers on their own, are kept', () => {
  for (const text of STANDARDS_AND_CODES) assert.equal(scrubContactDetails(text), text);
});

test('a standard or a RERA number cannot front a phone number', () => {
  for (const text of [
    'IS 98450:2012 345',
    'IS 98450-12345',
    'IS 456:2000 98450 12345',
    '98450 IS 456:2000 12345',
    '98450-IS 456:2000-12345',
    'IS 456:2000, 98450, IS 1786:2008, 12345',
    'IS 456:2000 98450 IS 456:2000 12345',
    '98450 IS 456:2000, IS 1786:2008 12345',
    'IS 456:20009845012345',
    'ISO 9001:2015, 9845012345',
    'ISO/IEC 98450:12345',
    'ISO/IEC 17025:2017 98450 12345',
    'ISO/IEC 17025:2017 9845O12345',
    'IS 456:2000 rahul@gmail.com',
    'IS 456:2000 wa.me/919845012345',
    'my number is 2062:2011',
    'P98450012345',
    'A98450001234',
    'P52100098450 12345',
    'P51900098450, 12345',
    'P5210001234 5',
    'P52100098450 one two three four five',
    'P02400098450 ONE-TWO-345',
    'rahul at buynbuild.in',
    'insta: buynbuild.in',
    'rahul@buynbuild.in',
    '9845012345.buynbuild.in',
    '98450 buynbuild.in 12345',
  ]) {
    assert.equal(hasContactDetails(text), true, text);
  }
});

test('every way of hiding a number, an address or a handle is refused', () => {
  for (const text of REFUSED) assert.equal(hasContactDetails(text), true, text);
});

test('prices, dates, areas, pincodes and RERA numbers are not contact details', () => {
  for (const text of KEPT) {
    assert.equal(hasContactDetails(text), false, text);
    assert.equal(scrubContactDetails(text), text);
  }
});

test('a Telangana RERA number, an ISO certificate and a registration number are kept', () => {
  for (const text of [
    'TS RERA P02400001234',
    'RERA No. P02400001234',
    'TS RERA registration number P02400001234',
    'ISO 9001:2015 certified builder',
    'An ISO 14001:2015 and safety audited firm',
    'MahaRERA registration number P52100012345',
    'MahaRERA reg. no. P52100012345',
  ]) {
    assert.equal(scrubContactDetails(text), text);
  }
});

test('a phone number written after a certificate or a RERA name is still removed', () => {
  for (const before of [
    'ISO',
    'ISO 9001:2015',
    'TS RERA P02400001234',
    'RERA registration',
    'RERA number',
    'RERA registration number',
    'MahaRERA registration number P52100012345',
  ]) {
    for (const phone of ['9845012345', 'P9845012345', '98450 12345', 'P09845012345']) {
      const text = `${before} ${phone}`;
      assert.ok(
        !scrubContactDetails(text).replace(/\D/g, '').includes('9845012345'),
        `${text} -> ${scrubContactDetails(text)}`,
      );
    }
  }
  // Only real certificate numbers are kept, so "ISO" cannot front a number.
  assert.equal(hasContactDetails('ISO 9845:2012'), true);
});

test('the check stays fast on long hostile text', () => {
  for (const text of [
    'a'.repeat(100_000),
    'a-'.repeat(50_000),
    '1,'.repeat(50_000),
    'a@'.repeat(50_000),
    `${'9'.padEnd(6)}`.repeat(16_000),
    'one one one one one x '.repeat(4_500),
    '\u0967'.repeat(6).concat(' x ').repeat(11_000),
    '1'.concat(' -'.repeat(50_000)),
    '1, '.repeat(33_000),
    '9 o '.repeat(25_000),
    '@ '.repeat(50_000),
    ' at '.repeat(25_000),
    'x dot '.repeat(16_000),
    '\uFE0F'.repeat(100_000),
    '1\u20131'.repeat(33_000),
    'iso '.repeat(25_000),
    'iso 9001:2015 '.repeat(7_000),
    'rera registration number '.repeat(4_000),
    'rera . . '.repeat(11_000),
    'IS 456:2000, '.repeat(8_000),
    'ISO/IEC 17025:2017, '.repeat(5_000),
    'P52100012345 '.repeat(8_000),
    'iso/iec '.repeat(12_500),
  ]) {
    const started = performance.now();
    hasContactDetails(text);
    scrubContactDetails(text);
    const took = performance.now() - started;
    assert.ok(took < 1_000, `${text.slice(0, 12)}... took ${Math.round(took)} ms`);
  }
});
