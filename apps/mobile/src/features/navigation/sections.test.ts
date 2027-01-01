import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountPath, isTabShown, messagesPath, notificationsPath, ownListPath, sectionMove, sectionOf, tabMethod } from './sections.ts';

test('staying in a section is not a move', () => {
  assert.equal(sectionMove('materials', 'materials'), null);
});

test('Materials and Services open over Properties, so Back returns to it', () => {
  assert.deepEqual(sectionMove('properties', 'materials'), { method: 'push', href: '/materials' });
  assert.deepEqual(sectionMove('properties', 'services'), { method: 'push', href: '/services' });
});

test('moving between Materials and Services replaces, so history stays two deep', () => {
  assert.deepEqual(sectionMove('materials', 'services'), { method: 'replace', href: '/services' });
  assert.deepEqual(sectionMove('services', 'materials'), { method: 'replace', href: '/materials' });
});

test('going to Properties goes back to it rather than stacking a second one', () => {
  assert.deepEqual(sectionMove('services', 'properties'), { method: 'dismissTo', href: '/' });
});

test('the section comes from the first route group', () => {
  assert.equal(sectionOf(['(materials)', '(cart)', 'cart']), 'materials');
  assert.equal(sectionOf(['(properties)', '(home)']), 'properties');
  assert.equal(sectionOf(['auth']), null);
  assert.equal(sectionOf([]), null);
});

test('Account names its section, because every section has one', () => {
  assert.equal(accountPath(['(properties)', '(account)', 'account']), '/(properties)/(account)/account');
  assert.equal(accountPath(['(materials)', '(account)', 'account']), '/(materials)/(account)/account');
  assert.equal(accountPath(['(services)', '(account)', 'account']), '/(services)/(account)/account');
  assert.equal(accountPath([]), '/(properties)/(account)/account');
});

test('the bell keeps you in your section', () => {
  assert.equal(notificationsPath('properties'), '/notifications');
  assert.equal(notificationsPath('materials'), '/(materials)/(account)/inbox');
  assert.equal(notificationsPath('services'), '/(services)/(account)/inbox');
});

test('a list opened from Account stays in Account, so Back returns there', () => {
  for (const section of ['properties', 'materials', 'services']) {
    const segments = [`(${section})`, '(account)', 'account'];
    assert.equal(ownListPath(segments, '/sell/leads'), `/(${section})/(account)/my-leads`);
    assert.equal(ownListPath(segments, '/sell/listings'), `/(${section})/(account)/my-listings`);
    assert.equal(ownListPath(segments, '/interests'), `/(${section})/(account)/my-interests`);
    assert.equal(ownListPath(segments, '/sell/enquiries'), `/(${section})/(account)/my-enquiries`);
    assert.equal(ownListPath(segments, '/support'), `/(${section})/(account)/my-messages`);
  }
  assert.equal(ownListPath(['(properties)', '(sell)', 'sell', 'leads'], '/sell/listings'), '/sell/listings');
});

test('Categories, Services Search and Interests are shown, whatever the flag', () => {
  for (const isOrdering of [false, true]) {
    for (const name of ['(categories)', '(find)', '(interests)']) {
      assert.equal(isTabShown(name, { isOrdering }), true, name);
    }
  }
});

test('Categories is built, so its tab shows whatever the flag', () => {
  for (const isOrdering of [false, true]) assert.equal(isTabShown('(categories)', { isOrdering }), true);
});

test('without ordering there is no Cart and no Orders', () => {
  assert.equal(isTabShown('(cart)', { isOrdering: false }), false);
  assert.equal(isTabShown('(orders)', { isOrdering: false }), false);
});

test('the List tab is there only while materials take enquiries', () => {
  assert.equal(isTabShown('(list)', { isOrdering: false }), true);
  assert.equal(isTabShown('(list)', { isOrdering: true }), false);
});

test('with ordering on, Cart and Orders are both there', () => {
  assert.equal(isTabShown('(cart)', { isOrdering: true }), true);
  assert.equal(isTabShown('(orders)', { isOrdering: true }), true);
});

test('Home and Account are always there', () => {
  for (const isOrdering of [false, true]) {
    for (const name of ['(home)', '(shop)', '(pros)', '(account)']) {
      assert.equal(isTabShown(name, { isOrdering }), true, name);
    }
  }
});

test('a tab of your own section is reached by navigating: a tab navigator ignores dismissTo', () => {
  for (const tab of ['(shop)', '(categories)', '(find)', '(account)']) {
    assert.equal(tabMethod(['(materials)', tab, 'page'], 'materials'), 'navigate', tab);
  }
});

test('from a page over the tabs, or another section, a tab is reached by popping back', () => {
  for (const segments of [['material', '[code]'], ['shop', '[id]'], ['(services)', '(account)', 'page']]) {
    assert.equal(tabMethod(segments, 'materials'), 'dismissTo', segments.join('/'));
  }
});

test('from Properties, the root, another section opens over it, so Back does not close the app', () => {
  assert.equal(tabMethod(['(properties)', '(account)', 'page'], 'materials'), 'push');
});

test('support messages opened from the bell keep the tab bar in every section', () => {
  for (const tab of ['(home)', '(search)', '(sell)', '(saved)']) {
    assert.equal(messagesPath(['(properties)', tab, 'notifications']), '/(properties)/(account)/my-messages');
  }
  assert.equal(messagesPath(['(materials)', '(account)', 'inbox']), '/(materials)/(account)/my-messages');
  assert.equal(messagesPath(['(services)', '(account)', 'inbox']), '/(services)/(account)/my-messages');
});
