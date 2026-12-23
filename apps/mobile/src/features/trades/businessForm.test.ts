import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBusiness, type BusinessDraft } from './businessForm.ts';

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
