import assert from 'node:assert/strict';
import test from 'node:test';

import { prepare } from './notifications.service.js';
import {
  listingPhotoRemoved,
  listingReviewed,
  listingTakenDown,
  sellerApplicationReviewed,
  supportAnswered,
} from './review-messages.js';

const application = { userId: 'u1', referenceNumber: 'BNB-SELLER-2026-123456', reviewerFeedback: null };

test('an approved seller is told they can start, and where', () => {
  const n = sellerApplicationReviewed('approved', application);
  assert.equal(n.kind, 'seller_application_approved');
  assert.match(n.body, /BNB-SELLER-2026-123456 is approved/);
  assert.equal(n.link, '/seller');
});

test('a rejection or a request for more quotes what the reviewer wrote for them', () => {
  // The form asks the reviewer to "say what is wrong, so the applicant can fix it".
  const feedback = 'The GST certificate is for a different business name.';
  assert.equal(sellerApplicationReviewed('rejected', { ...application, reviewerFeedback: feedback }).body, feedback);
  const more = sellerApplicationReviewed('more_info_required', { ...application, reviewerFeedback: feedback });
  assert.equal(more.kind, 'seller_application_more_info');
  assert.equal(more.title, 'We need a little more');
  // Their application, not "post a property", which is what /sell opens.
  assert.equal(more.link, '/seller');
});

test('a support answer never quotes the admin\'s own note', () => {
  // The response note is an internal record shown on no customer screen.
  const n = supportAnswered({ userId: 'u1', ticketCode: 'TKT-1042' });
  assert.equal(n.body, 'Request TKT-1042 has been answered.');
});

test('a live listing links to its page; a rejected one to where the note is shown', () => {
  const listing = {
    postedByUserId: 'u1',
    listingCode: 'PROP-2026-580608',
    title: '3 BHK near Gokul Road',
    reviewerFeedback: 'The photos show a different property.',
  };
  assert.equal(listingReviewed('published', listing).link, '/properties/PROP-2026-580608');
  const rejected = listingReviewed('rejected', listing);
  assert.equal(rejected.body, 'The photos show a different property.');
  assert.equal(rejected.link, '/sell/listed');
});

test('a reviewer who typed a phone number does not put it on a lock screen', () => {
  const n = prepare(
    sellerApplicationReviewed('more_info_required', {
      ...application,
      reviewerFeedback: 'Please call us on 98450 12345 about your PAN.',
    }),
  );
  assert.doesNotMatch(n.body, /98450/);
});

test('every link is an in-app path', () => {
  for (const n of [
    sellerApplicationReviewed('approved', application),
    sellerApplicationReviewed('rejected', application),
    supportAnswered({ userId: 'u1', ticketCode: 'TKT-1' }),
    listingReviewed('published', { postedByUserId: 'u', listingCode: 'PROP-1', title: 't', reviewerFeedback: null }),
    listingReviewed('rejected', { postedByUserId: 'u', listingCode: 'PROP-1', title: 't', reviewerFeedback: null }),
  ]) {
    assert.match(n.link ?? '', /^\/[A-Za-z0-9/_-]*$/);
  }
});

test('a removed floor plan is called a floor plan, not a photo', () => {
  const n = listingPhotoRemoved({
    postedByUserId: 'u1',
    listingCode: 'PROP-2026-000001',
    kind: 'floor_plan',
    reason: 'Shows the owner’s name',
  });
  assert.equal(n.title, 'A floor plan was removed');
  assert.equal(n.body, 'We removed a floor plan from PROP-2026-000001: "Shows the owner’s name"');
});

test('a take-down names the listing, says what to do, then why', () => {
  const n = listingTakenDown({ postedByUserId: 'u1', title: '2 BHK in Vidyanagar', reviewerFeedback: ' Sold already. ' });
  assert.equal(n.body, '"2 BHK in Vidyanagar" is off the site. You can post it again once this is fixed: Sold already.');
});

test('the longest title and reason still leave what to do on screen', () => {
  const n = prepare(
    listingTakenDown({ postedByUserId: 'u1', title: 'T'.repeat(200), reviewerFeedback: 'why '.repeat(250) }),
  );
  assert.equal(n.title, 'Listing taken down');
  assert.match(n.body, /post it again once this is fixed: why why/);
});
