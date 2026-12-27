import assert from 'node:assert/strict';
import { test } from 'node:test';
import { themeOfRoute } from './sectionTheme.ts';

test('each section and the screens opened from it wear its colours', () => {
  assert.equal(themeOfRoute('(properties)'), 'properties');
  assert.equal(themeOfRoute('properties/[code]/photos'), 'properties');
  assert.equal(themeOfRoute('requirements'), 'properties');
  assert.equal(themeOfRoute('(materials)'), 'materials');
  assert.equal(themeOfRoute('shop/[id]'), 'materials');
  assert.equal(themeOfRoute('services/experts/[code]'), 'services');
});

test('posting a property is Properties; the pages that look after a business are Services', () => {
  assert.equal(themeOfRoute('sell/property'), 'properties');
  assert.equal(themeOfRoute('become-pro'), 'properties');
  for (const name of [
    'sell/service',
    'sell/review/[code]',
    'sell/interest/[code]',
    'sell/work/[code]',
    'sell/add-job/[code]',
    'sell/verification/[code]',
  ]) {
    assert.equal(themeOfRoute(name), 'services', name);
  }
});

test('a screen that belongs to no section wears what is around it', () => {
  // "sell/leads" is a tab inside Properties, and "account" is in all three.
  for (const name of [
    'auth',
    'about',
    'support/index',
    'premium',
    'profile',
    'change-number',
    'onboarding',
    'account',
    'index',
    'sell/leads',
  ]) {
    assert.equal(themeOfRoute(name), null, name);
  }
});
