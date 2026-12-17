import assert from 'node:assert/strict';
import test from 'node:test';

import { zListingPhotoTag } from '@buybuild/contracts/schemas';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';

import { LISTING_PHOTO_TAGS } from '../estate.schema.js';
import { assertNoContactDetails, youTubeUrlOrThrow } from './listing-text-rules.js';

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
