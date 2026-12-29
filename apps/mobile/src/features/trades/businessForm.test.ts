import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OwnProvider } from '@buybuild/contracts/types';
import { buildBusiness, buildBusinessEdit, businessDraft, hasBusinessChanges, keptFor, toggleOther, type BusinessDraft } from './businessForm.ts';

const DRAFT: BusinessDraft = {
  businessName: ' Sharma Plumbing ',
  category: 'plumbing',
  about: '',
  locality: 'Vidyanagar',
  city: 'Hubballi',
  pincode: '580020',
  experienceYears: '',
  projectsCompleted: '',
};

test('a full form is sent trimmed, with its pincode and without the empty answers', () => {
  assert.deepEqual(buildBusiness(DRAFT), {
    ok: true,
    request: { businessName: 'Sharma Plumbing', category: 'plumbing', locality: 'Vidyanagar', city: 'Hubballi', pincode: '580020' },
  });
  const full = buildBusiness({ ...DRAFT, about: 'Taps.', experienceYears: '12', projectsCompleted: '0' });
  assert.ok(full.ok);
  assert.equal(full.request.experienceYears, 12);
  assert.equal(full.request.projectsCompleted, 0);
  assert.equal(full.request.about, 'Taps.');
});

test('the pincode is required, six digits, and never starts with 0', () => {
  for (const pincode of ['', '58002', '058002', '5800201']) {
    assert.deepEqual(buildBusiness({ ...DRAFT, pincode }), { ok: false, error: 'Enter a 6-digit pincode.', field: 'pincode' }, pincode);
  }
});

test('the first missing answer is named', () => {
  const errorFor = (over: Partial<BusinessDraft>) => {
    const built = buildBusiness({ ...DRAFT, ...over });
    return built.ok ? '' : built.error;
  };
  assert.match(errorFor({ businessName: 'ab' }), /name of the business/);
  assert.match(errorFor({ category: '' }), /trade/);
  assert.match(errorFor({ locality: ' ' }), /locality/);
  assert.match(errorFor({ city: '' }), /city/);
  assert.match(errorFor({ experienceYears: '71' }), /up to 70/);
  assert.match(errorFor({ projectsCompleted: '1.5' }), /whole number/);
});

const OWN: OwnProvider = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-2026-000001',
  businessName: 'Sharma Plumbing',
  category: 'plumbers',
  about: 'Taps.',
  locality: 'Vidyanagar',
  city: 'Hubballi',
  pincode: '580020',
  experienceYears: 4,
  projectsCompleted: 0,
  ratingCount: 0,
  isVerified: false,
  status: 'published',
  reviewerFeedback: null,
};

test('the edit form opens filled with the business, a zero left blank', () => {
  assert.deepEqual(businessDraft(OWN), {
    businessName: 'Sharma Plumbing',
    category: 'plumbers',
    about: 'Taps.',
    locality: 'Vidyanagar',
    city: 'Hubballi',
    pincode: '580020',
    experienceYears: '4',
    projectsCompleted: '',
  });
});

test('an edit sends only what changed, never the trade', () => {
  const draft = { ...businessDraft(OWN), category: 'electricians', city: ' Dharwad ' };
  assert.deepEqual(buildBusinessEdit(draft, OWN), { ok: true, changes: { city: 'Dharwad' } });
});

test('clearing an optional answer is sent, not left out', () => {
  const draft = { ...businessDraft(OWN), about: '', experienceYears: '' };
  assert.deepEqual(buildBusinessEdit(draft, OWN), { ok: true, changes: { about: '', experienceYears: 0 } });
});

test('an edit that changes nothing, or breaks a rule of the listing form, is not sent', () => {
  assert.deepEqual(buildBusinessEdit(businessDraft(OWN), OWN), { ok: false, error: 'Change a detail first.' });
  assert.deepEqual(buildBusinessEdit({ ...businessDraft(OWN), pincode: '1' }, OWN), {
    ok: false,
    error: 'Enter a 6-digit pincode.',
    field: 'pincode',
  });
});

test('other services go without the main trade or repeats, ten at the most', () => {
  const built = buildBusiness({ ...DRAFT, category: 'contractors', alsoCategories: ['roofing', 'civil_contractors', 'roofing', 'painting'] });
  assert.ok(built.ok);
  assert.deepEqual(built.request.alsoCategories, ['roofing', 'painting']);
  const many = buildBusiness({ ...DRAFT, alsoCategories: Array.from({ length: 12 }, (_, i) => `trade_${i}`) });
  assert.ok(many.ok);
  assert.equal(many.request.alsoCategories?.length, 10);
});

test('the edit form opens with the other services already listed', () => {
  assert.deepEqual(businessDraft({ ...OWN, alsoCategories: ['electricians'] }).alsoCategories, ['electricians']);
});

test('an edit sends the other services only when they changed, in any order, and an empty list clears them', () => {
  const business = { ...OWN, alsoCategories: ['electricians', 'painting'] };
  const draft = businessDraft(business);
  assert.deepEqual(buildBusinessEdit({ ...draft, alsoCategories: ['painting', 'electricians'] }, business), { ok: false, error: 'Change a detail first.' });
  assert.deepEqual(buildBusinessEdit({ ...draft, alsoCategories: ['painting'] }, business), { ok: true, changes: { alsoCategories: ['painting'] } });
  assert.deepEqual(buildBusinessEdit({ ...draft, alsoCategories: [] }, business), { ok: true, changes: { alsoCategories: [] } });
});

test('ticking adds and takes away, and stops at ten', () => {
  assert.deepEqual(toggleOther(['painting'], 'roofing'), ['painting', 'roofing']);
  assert.deepEqual(toggleOther(['painting', 'roofing'], 'painting'), ['roofing']);
  const full = Array.from({ length: 10 }, (_, i) => `trade_${i}`);
  assert.deepEqual(toggleOther(full, 'roofing'), full);
  assert.equal(toggleOther(full, 'trade_0').length, 9);
});

test('a new main trade keeps only the other services its own groups offer', () => {
  assert.deepEqual(keptFor('electricians', ['plumbers', 'baby_care', 'electricians']), ['plumbers']);
  assert.deepEqual(keptFor('florist', ['plumbers']), []);
});

test('a form is changed only when what is typed or picked differs from how it opened', () => {
  const opened: BusinessDraft = {
    businessName: '',
    category: '',
    about: '',
    locality: '',
    city: '',
    pincode: '',
    experienceYears: '',
    projectsCompleted: '',
  };
  assert.equal(hasBusinessChanges({ ...opened, alsoCategories: [] }, opened), false);
  assert.equal(hasBusinessChanges({ ...opened, about: 'We paint homes' }, opened), true);
  assert.equal(hasBusinessChanges({ ...opened, alsoCategories: ['painting'] }, opened), true);
});
