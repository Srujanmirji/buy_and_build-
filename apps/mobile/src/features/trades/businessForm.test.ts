import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OwnProvider } from '@buybuild/contracts/types';
import { buildBusiness, buildBusinessEdit, businessDraft, type BusinessDraft } from './businessForm.ts';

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
    assert.deepEqual(buildBusiness({ ...DRAFT, pincode }), { ok: false, error: 'Enter a 6-digit pincode.' }, pincode);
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
  });
});
