import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTabShown, sectionMove, sectionOf } from './sections.ts';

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

test('without ordering there is no Cart, and Orders is only for someone signed in', () => {
  const off = { isOrdering: false };
  assert.equal(isTabShown('(cart)', { ...off, isSignedIn: false }), false);
  assert.equal(isTabShown('(cart)', { ...off, isSignedIn: true }), false);
  assert.equal(isTabShown('(orders)', { ...off, isSignedIn: false }), false);
  assert.equal(isTabShown('(orders)', { ...off, isSignedIn: true }), true);
  assert.equal(isTabShown('(categories)', { ...off, isSignedIn: false }), true);
});

test('with ordering on, Cart and Orders are both there', () => {
  assert.equal(isTabShown('(cart)', { isOrdering: true, isSignedIn: false }), true);
  assert.equal(isTabShown('(orders)', { isOrdering: true, isSignedIn: false }), true);
});
