import assert from 'node:assert/strict';
import { test } from 'node:test';
import { destinationFor, homeMethod, iconForKind, plainBody, pushDestination, reachable, sectionsByDay, whenLabel } from './inbox.ts';

test('links with a screen in the app open that screen', () => {
  assert.deepEqual(destinationFor('/properties/PROP-2026-000001'), { app: '/properties/PROP-2026-000001' });
  assert.deepEqual(destinationFor('/order/BNB-2026-000123'), { app: '/order/BNB-2026-000123' });
  assert.deepEqual(destinationFor('/sell'), { app: '/sell' });
  assert.deepEqual(destinationFor('/account'), { app: '/(properties)/(account)/account' });
});

test('with ordering off the Orders tab is hidden, so an order link opens the website', () => {
  const order = { app: '/order/BNB-2026-000123' };
  assert.deepEqual(reachable(order, false), { site: '/account/orders' });
  assert.deepEqual(reachable(order, true), order);
  assert.deepEqual(reachable({ app: '/sell' }, false), { app: '/sell' });
  assert.deepEqual(reachable({ site: '/support' }, false), { site: '/support' });
});

test('website paths are translated to where the app keeps the same thing', () => {
  assert.deepEqual(destinationFor('/sell/listed'), { app: '/sell/listings' });
  assert.deepEqual(destinationFor('/account/leads'), { app: '/sell/leads' });
  assert.deepEqual(destinationFor('/account/business'), { app: '/sell/business' });
  assert.deepEqual(destinationFor('/seller/enquiries'), { app: '/sell/enquiries' });
  assert.deepEqual(destinationFor('/account/searches'), { app: '/saved?show=searches' });
  assert.deepEqual(destinationFor('/properties/requirements/mine'), { app: '/requirements' });
  // "A buyer answered you": the responder's list.
  assert.deepEqual(destinationFor('/properties/requirements'), { app: '/requirements/answers' });
});

test('a support answer opens the person’s own messages', () => {
  assert.deepEqual(destinationFor('/support'), { app: '/support' });
});

test('a link the app has no screen for opens the website instead', () => {
  for (const link of ['/seller', '/services/workspace', '/agent/dashboard', '/properties/projects/PRJ-1']) {
    assert.deepEqual(destinationFor(link), { site: link }, link);
  }
});

test('every link a listing notification can carry goes somewhere the app has, or the website, never nowhere', () => {
  const links: [string, { app: string } | { site: string }][] = [
    // listing approved or restored, saved-listing price drop or "no longer available": the page says if it is gone.
    ['/properties/PROP-2026-000123', { app: '/properties/PROP-2026-000123' }],
    // not approved, taken down, a photo removed, paused, expiring or expired: the owner's list.
    ['/sell/listed', { app: '/sell/listings' }],
    ['/sell', { app: '/sell' }],
    ['/account/leads', { app: '/sell/leads' }],
    ['/account/searches', { app: '/saved?show=searches' }],
    // a response to a buyer requirement: the app's My requirements screen.
    ['/properties/requirements/mine', { app: '/requirements' }],
    ['/properties/projects/PRJ-2026-000001', { app: '/properties/projects/PRJ-2026-000001' }],
    ['/properties/projects', { app: '/projects' }],
    ['/agent/projects/9b2f', { site: '/agent/projects/9b2f' }],
  ];
  for (const [link, expected] of links) assert.deepEqual(destinationFor(link), expected, link);
});

test('a website page under /properties that is not a listing opens the website, not a listing screen that would say "no longer listed"', () => {
  for (const link of ['/properties/post', '/properties/compare']) {
    assert.deepEqual(destinationFor(link), { site: link }, link);
  }
});

test('no link, or one that is not an in-app path, goes nowhere', () => {
  assert.equal(destinationFor(null), null);
  assert.equal(destinationFor('https://evil.example/phish'), null);
  assert.equal(destinationFor('//evil.example'), null);
  assert.equal(destinationFor('/order/../../x'), null);
});

test('notifications split into Today and Earlier by the phone own calendar day', () => {
  const now = new Date(2026, 11, 6, 15, 0);
  const at = (day: number, hour: number) => ({ id: `${day}-${hour}`, createdAt: new Date(2026, 11, day, hour).toISOString() });

  const sections = sectionsByDay([at(6, 14), at(6, 0), at(5, 23), at(1, 9)], now);

  assert.deepEqual(
    sections.map((section) => [section.title, section.data.map((item) => item.id)]),
    [
      ['Today', ['6-14', '6-0']],
      ['Earlier', ['5-23', '1-9']],
    ],
  );
});

test('an empty section is left out', () => {
  const now = new Date(2026, 11, 6, 15, 0);
  assert.deepEqual(
    sectionsByDay([{ id: 'a', createdAt: new Date(2026, 10, 1).toISOString() }], now).map((section) => section.title),
    ['Earlier'],
  );
  assert.deepEqual(sectionsByDay([], now), []);
});

test('a time today reads as a clock time; anything older as its date', () => {
  const now = new Date(2026, 11, 6, 15, 0);
  assert.equal(whenLabel(new Date(2026, 11, 6, 15, 5).toISOString(), now), '3:05 pm');
  assert.equal(whenLabel(new Date(2026, 11, 6, 0, 30).toISOString(), now), '12:30 am');
  assert.equal(whenLabel(new Date(2026, 11, 6, 12, 0).toISOString(), now), '12:00 pm');
  assert.equal(whenLabel(new Date(2026, 11, 5, 23, 0).toISOString(), now), '5 Dec 2026');
  assert.equal(whenLabel('nope', now), '');
});

test('tapping a push opens what its link names, the same way the inbox does', () => {
  assert.deepEqual(pushDestination({ link: '/order/BNB-2026-000123' }), { app: '/order/BNB-2026-000123' });
  assert.deepEqual(pushDestination({ link: '/account/searches' }), { app: '/saved?show=searches' });
  assert.deepEqual(pushDestination({ link: '/support' }), { app: '/support' });
});

test('a push with no link, or one the app does not trust, opens the inbox', () => {
  for (const data of [undefined, null, {}, { link: null }, { link: 42 }, { link: ['/order/BNB-2026-000123'] }, { link: 'https://evil.example' }, { link: '//evil.example' }]) {
    assert.deepEqual(pushDestination(data), { app: '/notifications' }, JSON.stringify(data));
  }
});

test('each kind of notification has an icon, and a kind this app has not heard of gets the bell', () => {
  const icons = {
    contact_revealed: 'phone',
    enquiry_received: 'user',
    material_enquiry_received: 'user',
    service_update: 'user',
    saved_search_match: 'search',
    support_replied: 'message',
    requirement_response: 'message',
    listing_approved: 'tag',
    project_reviewed: 'tag',
    saved_listing_price_drop: 'heart',
    order_delivered: 'box',
    something_new: 'bell',
  };
  for (const [kind, icon] of Object.entries(icons)) assert.equal(iconForKind(kind), icon, kind);
});

test('a saved search quoted in a notification reads with commas, not middle dots', () => {
  assert.equal(
    plainBody('1 new home matches “To rent in Hubballi · 2 BHK”. Open Saved searches to see it.'),
    '1 new home matches “To rent in Hubballi, 2 BHK”. Open Saved searches to see it.',
  );
  assert.equal(plainBody('Open to read the answer'), 'Open to read the answer');
});

test('Browse homes switches tabs from another Properties tab, and pops from Home or another section', () => {
  for (const tab of ['(search)', '(saved)', '(sell)', '(account)']) {
    assert.equal(homeMethod(['(properties)', tab, 'notifications']), 'push', tab);
  }
  assert.equal(homeMethod(['(properties)', '(home)', 'notifications']), 'dismissTo');
  assert.equal(homeMethod(['(materials)', '(account)', 'inbox']), 'dismissTo');
  assert.equal(homeMethod(['(services)', '(account)', 'inbox']), 'dismissTo');
});
