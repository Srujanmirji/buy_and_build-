import assert from 'node:assert/strict';
import test from 'node:test';

import { LISTING_TEXT_FIELDS } from '@buybuild/contracts/contact-details';
import { zListingPhotoTag, zPublicListing, zSubmitListingRequest, zUpdateListingRequest } from '@buybuild/contracts/schemas';
import type { z } from 'zod';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';

import { LISTING_PHOTO_TAGS } from '../estate.schema.js';
import { assertListingText, assertNoContactDetails, youTubeUrlOrThrow } from './listing-text-rules.js';

const ID = 'dQw4w9WgXcQ';
const STORED = `https://www.youtube.com/watch?v=${ID}`;

test('every accepted YouTube shape is stored as one watch URL', () => {
  for (const link of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `http://www.youtube.com/watch?v=${ID}&t=42s`,
    `http://youtu.be/${ID}?si=abc`,
    `  https://youtu.be/${ID}  `,
  ]) {
    assert.equal(normaliseYouTubeUrl(link), STORED, link);
  }
});

test('anything else is not a YouTube link', () => {
  for (const link of [
    '',
    'youtube.com/watch?v=dQw4w9WgXcQ',
    `https://vimeo.com/${ID}`,
    `https://www.youtube.com.evil.example/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}x`,
    'https://www.youtube.com/watch?v=short',
    `https://www.youtube.com/embed/${ID}`,
    `https://youtube.com/shorts/${ID}/extra`,
    `javascript:alert(1)//youtu.be/${ID}`,
    `ftp://youtu.be/${ID}`,
    `https://user@youtu.be/${ID}`,
  ]) {
    assert.equal(normaliseYouTubeUrl(link), null, link);
  }
  assert.throws(() => youTubeUrlOrThrow('https://example.com'), {
    code: 'VIDEO_URL_INVALID',
    message: 'Paste a YouTube link.',
  });
});

test('a phone number or email in the description or title is refused', () => {
  for (const description of [
    'Call +91 98450 12345 for a visit',
    'Call 9845012345',
    'Call 98450-12345',
    'Mail owner@example.com',
  ]) {
    assert.throws(
      () => assertNoContactDetails({ description }),
      {
        code: 'DESCRIPTION_HAS_CONTACT_DETAILS',
        message:
          'Remove phone numbers, emails and links from the description; buyers reach you through Buy N Build.',
      },
      description,
    );
  }
  assert.throws(() => assertNoContactDetails({ title: '2 BHK, call 9845012345' }), {
    code: 'TITLE_HAS_CONTACT_DETAILS',
  });
});

test('a listing code, a price and a pincode are not contact details', () => {
  assert.doesNotThrow(() =>
    assertNoContactDetails({
      title: '2 BHK at ₹65,00,000',
      description: 'Listed as PROP-2026-000001. Vidyanagar, Hubballi 580029. Asking ₹65,00,000.',
    }),
  );
  assert.doesNotThrow(() => assertNoContactDetails({}));
});

test('the database tag list is the contract tag list', () => {
  // The CHECK is built from LISTING_PHOTO_TAGS; the API validates with the contract enum.
  assert.deepEqual([...LISTING_PHOTO_TAGS], zListingPhotoTag.options);
});

test('a link or a long digit run is refused with a message that names links', () => {
  // A real date passes (see contact-scrub.test.ts); eight bare digits do not.
  for (const description of ['See www.example.in', 'Possession 31032027']) {
    assert.throws(() => assertNoContactDetails({ description }), {
      message: /phone numbers, emails and links/,
    });
  }
});

/** Text on the public listing a poster cannot type freely, and why. */
const NOT_POSTER_TEXT: Record<string, string> = {
  id: 'made by the server',
  listingCode: 'a platform code',
  pincode: 'six digits, by the request pattern',
  propertySubtype: 'one of PROPERTY_SUBTYPES, checked by assertCoherent',
  gateClosesAt: 'HH:MM, by the request pattern',
  'visitAvailability.from': 'HH:MM, by the request pattern',
  'visitAvailability.to': 'HH:MM, by the request pattern',
  facing: 'a request enum',
  parking: 'a request enum',
  amenities: 'the ListingAmenity request enum',
  videoUrl: 'stored only as a YouTube watch URL',
  availableFrom: 'a date',
  // Not checked anywhere yet: the poster's account name or approved agent display name.
  sellerName: 'set in identity and agent applications, not the post form',
  sellerSince: 'a timestamp',
  publishedAt: 'a timestamp',
  coverImageUrl: 'a storage URL the server makes',
  'video.id': 'made by the server',
  'video.url': 'a storage URL the server makes',
  'voiceOver.id': 'made by the server',
  'voiceOver.url': 'a storage URL the server makes',
  'photos.id': 'made by the server',
  'photos.url': 'a storage URL the server makes',
  'floorPlans.id': 'made by the server',
  'floorPlans.url': 'a storage URL the server makes',
};

/** Every string a public listing carries, as a dotted path; lists and nesting unwrapped. */
function stringPaths(schema: z.ZodType, path = ''): string[] {
  const def = schema.def as { type: string; innerType?: z.ZodType; element?: z.ZodType; shape?: Record<string, z.ZodType> };
  if (def.innerType && ['optional', 'nullable', 'default'].includes(def.type)) return stringPaths(def.innerType, path);
  if (def.type === 'array' && def.element) return stringPaths(def.element, path);
  if (def.type === 'object' && def.shape) {
    return Object.entries(def.shape).flatMap(([key, value]) => stringPaths(value, path ? `${path}.${key}` : key));
  }
  return def.type === 'string' ? [path] : [];
}

test('every text a public listing shows is checked for contact details or has a reason it need not be', () => {
  const paths = stringPaths(zPublicListing);
  assert.ok(paths.includes('landmark') && paths.includes('photos.url'), 'the walk reaches fields and nested lists');
  const unchecked = paths.filter((path) => !(path in LISTING_TEXT_FIELDS) && !(path in NOT_POSTER_TEXT));
  assert.deepEqual(unchecked, [], 'add each to LISTING_TEXT_FIELDS, or to NOT_POSTER_TEXT with the reason');
});

test('every public text field is refused with its own code and message', () => {
  for (const field of Object.keys(LISTING_TEXT_FIELDS) as Array<keyof typeof LISTING_TEXT_FIELDS>) {
    const value = field === 'idealFor' || field === 'currentBusiness' ? ['Clinic', 'Call 98450 12345'] : 'Call 98450 12345';
    const code = `${field.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}_HAS_CONTACT_DETAILS`;
    assert.throws(() => assertNoContactDetails({ [field]: value }), {
      code,
      message: `Remove phone numbers, emails and links from the ${LISTING_TEXT_FIELDS[field]}; buyers reach you through Buy N Build.`,
    });
  }
});

test('a number split across two tags is refused', () => {
  assert.throws(() => assertNoContactDetails({ idealFor: ['98450', '12345'] }), { code: 'IDEAL_FOR_HAS_CONTACT_DETAILS' });
  assert.doesNotThrow(() => assertNoContactDetails({ idealFor: ['Clinic', 'Bank'], currentBusiness: ['Bakery'] }));
});

test('a number split across two short fields shown side by side is refused, naming the field that completes it', () => {
  assert.throws(() => assertNoContactDetails({ landmark: '98450', projectName: '12345' }), {
    code: 'PROJECT_NAME_HAS_CONTACT_DETAILS',
  });
  assert.throws(() => assertNoContactDetails({ subLocality: 'Sector 98450', towerName: '12345' }), {
    code: 'TOWER_NAME_HAS_CONTACT_DETAILS',
  });
  assert.doesNotThrow(() =>
    assertNoContactDetails({ subLocality: 'Sector 62', landmark: 'Near gate 4', towerName: 'Tower 12', directions: '200 m from the metro' }),
  );
});

test('a RERA number is not taken for a phone number, unless it hides one', () => {
  for (const reraNumber of ['PRM/KA/RERA/1251/309/PR/171015/000123', 'PRM/KA/RERA/1251/446/PR/070119/002293', 'WBRERA/P/KOL/2023/000123', 'P52100012345', 'P51700000001', 'TN/29/Building/0123/2020', 'UPRERAPRJ12345']) {
    assert.doesNotThrow(() => assertNoContactDetails({ reraNumber }), reraNumber);
  }
  // P99000012345 is refused too: its digits start with a mobile number.
  for (const reraNumber of ['9845012345', 'P9845012345', 'P98450123456', 'P99000012345', 'PRM/KA/RERA/98450/12345', 'A98450B12345', 'RERA 98450 X 12345', 'PRM/KA/RERA/98450/X/12345', 'CALL 9845 O 12345', 'P 98450 Z 12345', 'SMS-9845-B-012345', 'P19845012345', 'rera@example.com', 'www.rahulhomes.in', 't.me/rahul99', 'whatsapp 98450']) {
    assert.throws(() => assertNoContactDetails({ reraNumber }), { code: 'RERA_NUMBER_HAS_CONTACT_DETAILS' }, reraNumber);
  }
});

test('a RERA number spelled out in words is still a phone number', () => {
  for (const reraNumber of [
    'nine eight four five oh one two three four five',
    'NINE EIGHT FOUR FIVE OH ONE TWO THREE FOUR FIVE',
    'P nine 8 four 5 zero 1 two 3 four 5',
  ]) {
    assert.throws(() => assertNoContactDetails({ reraNumber }), { code: 'RERA_NUMBER_HAS_CONTACT_DETAILS' }, reraNumber);
  }
});

test('a Telangana RERA number passes, and only that exact shape', () => {
  for (const reraNumber of ['P02400001234', 'p01100005678', 'P05200000001']) {
    assert.doesNotThrow(() => assertNoContactDetails({ reraNumber }), reraNumber);
  }
  for (const reraNumber of ['P09845012345', 'P0240000123', 'P00845012345', 'P06845012345', 'Q02400001234', 'P02400001234 P09845012345']) {
    assert.throws(() => assertNoContactDetails({ reraNumber }), { code: 'RERA_NUMBER_HAS_CONTACT_DETAILS' }, reraNumber);
  }
});

test('what people type before a RERA number is allowed, and a landline shaped like a Telangana one is not', () => {
  for (const reraNumber of ['TS RERA P02400001234', 'RERA No. PRM/KA/RERA/1251/310/PR/190916/002868']) {
    assert.doesNotThrow(() => assertNoContactDetails({ reraNumber }), reraNumber);
  }
  for (const reraNumber of ['P04023456789', 'RERA No. 9845012345 X']) {
    assert.throws(() => assertNoContactDetails({ reraNumber }), { code: 'RERA_NUMBER_HAS_CONTACT_DETAILS' }, reraNumber);
  }
});

test('an amenity is one of the known keys, so it cannot carry free text', () => {
  for (const schema of [zSubmitListingRequest.shape.amenities, zUpdateListingRequest.shape.amenities]) {
    assert.equal(schema.safeParse(['lift', 'power_backup']).success, true);
    assert.equal(schema.safeParse(['whatsapp_9845012345']).success, false);
    assert.equal(schema.safeParse(['Lift']).success, false);
  }
});

test('an emoji in the area is refused; Indian scripts and punctuation are not', () => {
  for (const localityPublic of ['ವಿದ್ಯಾನಗರ', 'क्\u200Dष नगर', '#12, 3rd Cross & Main Rd. / Phase-2 (East)']) {
    assert.doesNotThrow(() => assertListingText({ localityPublic }), localityPublic);
  }
  assert.throws(() => assertListingText({ localityPublic: 'Vidyanagar 🏠' }), {
    code: 'LOCALITY_PUBLIC_HAS_EMOJI',
    statusCode: 400,
    message: 'Remove the emoji from the area name.',
  });
});
