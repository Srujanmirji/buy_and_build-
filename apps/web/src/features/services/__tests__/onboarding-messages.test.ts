import { expect, it } from 'vitest';
import { newProfessionalDraft, onboardingErrors, type ProfessionalDraft } from '../onboarding';

const complete: ProfessionalDraft = {
  ...newProfessionalDraft(false, 'Hubballi', '580020'),
  businessName: 'Vijay Plumbing',
  category: 'plumbers',
};
const many = (count: number, item = 'Item') =>
  Array.from({ length: count }, (_, at) => `${item} ${at}`).join(', ');

it('finds nothing to correct in a complete form', () => {
  expect(onboardingErrors(complete, 3)).toEqual({});
});

it.each<[string, Partial<ProfessionalDraft>, string]>([
  ['businessName', { businessName: '' }, 'Enter your name or business name (at least 2 letters).'],
  ['category', { category: '' }, 'Choose the service you offer.'],
  ['city', { city: '' }, 'Enter your city (at least 2 letters).'],
  ['locality', { locality: 'A' }, 'Choose your area from the list, or leave it empty.'],
  ['pincode', { pincode: '12' }, 'Enter a valid six-digit pincode.'],
  ['experienceYears', { experienceYears: 'abc' }, 'Choose your experience.'],
  [
    'projectsCompleted',
    { projectsCompleted: '-1' },
    'Choose how many projects you have completed.',
  ],
  ['specializations', { specializations: 'A' }, 'Choose the work you take on from the list.'],
  ['languages', { languages: many(11, 'Language') }, 'Choose up to 10 languages from the list.'],
  ['credentials', { credentials: 'A'.repeat(2001) }, 'Choose fewer qualifications.'],
  // No field of its own on the form, so it says only that something needs a look.
  ['about', { about: 'A'.repeat(2001) }, 'Check this detail and change it.'],
])('says in plain words what %s needs', (key, change, message) => {
  expect(onboardingErrors({ ...complete, ...change }, 3)).toEqual({ [key]: message });
});
