import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProfessionalProfile } from '@buybuild/contracts/types';
import {
  expertFilters,
  expertPath,
  expertPlace,
  expertQuery,
  expertSearchChange,
  expertsTitle,
  otherSpecializations,
  roleNames,
  spoken,
} from './expertSearch.ts';

const profile = (change: Partial<ProfessionalProfile>): ProfessionalProfile => ({
  providerId: 'p',
  isExpert: true,
  headline: '',
  expertTypes: [],
  specializations: [],
  languages: [],
  consultationModes: [],
  credentials: '',
  isActive: true,
  ...change,
});

test("the address says the kind and the words; the buyer's district fills an unsaid city", () => {
  assert.deepEqual(expertFilters({}, 'Dharwad'), { type: '', q: '', city: 'Dharwad' });
  assert.deepEqual(expertFilters({ type: 'tax', q: ' gst ', city: 'Hubballi' }, 'Dharwad'), {
    type: 'tax',
    q: 'gst',
    city: 'Hubballi',
  });
  assert.equal(expertFilters({ city: 'all' }, 'Dharwad').city, '');
  assert.equal(expertFilters({ type: 'plumber' }, null).type, '');
  assert.equal(expertFilters({ q: 'a'.repeat(200) }, null).q.length, 160);
});

test('nothing empty is sent, and no comma part the server would refuse', () => {
  assert.equal(expertQuery({ type: '', q: '', city: '' }, 0), 'offset=0');
  assert.equal(
    expertQuery({ type: 'legal', q: 'a, b', city: 'Hubballi,' }, 12),
    'offset=12&type=LEGAL%20%2F%20COMPLIANCE%20CONSULTANT&city=Hubballi&q=a%2C%20b',
  );
});

test('the count says what and where', () => {
  assert.equal(expertsTitle(1, 'Hubballi'), '1 expert in Hubballi');
  assert.equal(expertsTitle(3, ''), '3 experts');
});

test('roles are named one by one, and the rest of what they typed is kept apart', () => {
  const both = profile({
    expertTypes: ['Civil Engineer', 'Project Manager'],
    specializations: ['tax consultants', 'Site inspection'],
  });
  assert.deepEqual(roleNames(both), ['Civil engineer', 'Tax consultant', 'Project Manager']);
  // The website's other spelling of a kind is still that kind.
  const sheet = { ...both, expertTypes: [], specializations: ['INTERIOR DESIGNERS'] };
  assert.deepEqual(roleNames(sheet), ['Interior designer']);
  assert.deepEqual(otherSpecializations(sheet), []);
  assert.deepEqual(otherSpecializations(both), ['Site inspection']);
});

test('languages read as a sentence, and a place leaves out what is blank', () => {
  assert.equal(spoken(['Kannada', 'Hindi', 'English']), 'Kannada, Hindi and English');
  assert.equal(spoken(['Kannada']), 'Kannada');
  assert.equal(expertPlace({ locality: ' ', city: 'Hubballi' }), 'Hubballi');
  assert.equal(expertPath('SRV-1'), '/services/experts/SRV-1');
});

test('a kind typed by the name the app shows searches that kind, not the words', () => {
  assert.deepEqual(expertSearchChange(' vastu consultant '), { type: 'vastu', q: undefined });
  assert.deepEqual(expertSearchChange('Civil engineers'), { type: 'civil', q: undefined });
  assert.deepEqual(expertSearchChange('Valuation Engineer'), { type: 'valuers', q: undefined });
  assert.deepEqual(expertSearchChange(' Ravi '), { q: 'Ravi' });
  assert.deepEqual(expertSearchChange('  '), { q: undefined });
});
