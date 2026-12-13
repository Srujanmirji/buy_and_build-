import { beforeEach, describe, expect, test } from 'vitest';
import { EMPTY_BRANCHES, cleanTags, percentBp } from '@buybuild/utils/listing-form/post-branches';
import { EMPTY_DRAFT, stepErrors, stepSummary, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { loadDraft } from '../post-draft-storage';

const OFFICE: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'sale',
  category: 'commercial',
  propertyType: 'commercial_office',
  transactionType: 'resale',
  price: '24000000',
  area: '2400',
};

describe('percent to basis points', () => {
  test('a percent a year is sent as basis points, decimals included', () => {
    expect(percentBp('7.5', 20)).toBe(750);
    expect(percentBp('20', 20)).toBe(2000);
    expect(percentBp('0', 20)).toBe(0);
    expect(percentBp('', 20)).toBeUndefined();
  });

  test('a return above 20% or a figure that is not one is an error, not sent', () => {
    expect(percentBp('21', 20)).toBeNull();
    expect(percentBp('7.555', 20)).toBeNull();
    expect(percentBp('abc', 20)).toBeNull();
    const draft: OwnerListingDraft = { ...OFFICE, isPreLeased: 'no', expectedRoi: '21' };
    expect(stepErrors('pricing', draft).expectedRoi).toBe('Enter a return between 0 and 20% a year.');
    expect(toFields(draft).expectedRoiBp).toBeUndefined();
  });

  test('a hidden answer left from another purpose never blocks the step', () => {
    const rent: OwnerListingDraft = { ...OFFICE, purpose: 'rent', transactionType: '', price: '90000', isPreLeased: 'no', expectedRoi: '25' };
    expect(stepErrors('pricing', rent)).not.toHaveProperty('expectedRoi');
  });

  test('rent escalation takes up to 100%', () => {
    const rent: OwnerListingDraft = { ...OFFICE, purpose: 'rent', transactionType: '', price: '90000', rentEscalation: '100' };
    expect(toFields(rent).rentEscalationBp).toBe(10_000);
    expect(stepErrors('pricing', { ...rent, rentEscalation: '101' }).rentEscalation).toBeDefined();
  });
});

describe('seats', () => {
  test('a range that runs backwards is an error and its top is not sent', () => {
    const draft: OwnerListingDraft = { ...OFFICE, seatsMin: '40', seatsMax: '30' };
    expect(stepErrors('details', draft).seatsMax).toBe('Enter at least as many seats as in "Seats, from".');
    expect(toFields(draft)).toMatchObject({ seatsMin: 40, seatsMax: undefined });
    expect(stepErrors('details', { ...draft, seatsMax: '40' })).not.toHaveProperty('seatsMax');
  });

  test('a count out of range is an error', () => {
    expect(stepErrors('details', { ...OFFICE, cabins: '501' }).cabins).toMatch(/0 to 500/);
  });

  test('the details summary says what kind, how big and how many seats', () => {
    expect(stepSummary('details', { ...OFFICE, seatsMin: '40' })).toBe('Office · 2,400 sq ft · 40 seats');
    const plot: OwnerListingDraft = {
      ...EMPTY_DRAFT,
      category: 'plot',
      propertyType: 'plot',
      areaUnit: 'sqyd',
      area: '1200',
      plotLength: '30',
      plotBreadth: '40',
    };
    expect(stepSummary('details', plot)).toBe('Plot · 1,200 sq yd · 30 × 40 ft');
  });
});

describe('tags', () => {
  test('trimmed, each once whatever its case, 60 characters and 20 tags at most', () => {
    expect(cleanTags([' Office ', 'office', 'Bank', '', '  ', 'a'.repeat(61), 7, 'BANK'])).toEqual(['Office', 'Bank']);
    expect(cleanTags(Array.from({ length: 25 }, (_, index) => `Tag ${index}`))).toHaveLength(20);
    expect(cleanTags('Office')).toEqual([]);
  });
});

describe('lock-in', () => {
  test('a commercial lease takes up to 120 months; more is an error and not sent', () => {
    const rent: OwnerListingDraft = { ...OFFICE, purpose: 'rent', transactionType: '', price: '90000', isOwner: true };
    expect(toFields({ ...rent, lockInMonths: '120' }).lockInMonths).toBe(120);
    expect(toFields({ ...rent, lockInMonths: '121' }).lockInMonths).toBeUndefined();
    expect(stepErrors('amenities', { ...rent, lockInMonths: '121' }).lockInMonths).toBeDefined();
  });
});

describe('a draft saved in this browser', () => {
  const KEY = 'buybuild_owner_listing_draft_v1';
  beforeEach(() => localStorage.clear());

  test('an old draft without the new answers gets every one empty', () => {
    // Saved before PR 4a: none of its keys at all.
    const old = Object.fromEntries(Object.entries(OFFICE).filter(([key]) => !(key in EMPTY_BRANCHES)));
    localStorage.setItem(KEY, JSON.stringify(old));
    const restored = loadDraft();
    expect(restored).toMatchObject({ propertyType: 'commercial_office', buildingType: '', idealFor: [], isPreLeased: '', plotLength: '' });
    expect(restored.isDepositNegotiable).toBe(false);
  });

  test('a value this form does not offer is dropped', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...OFFICE,
        buildingType: 'castle',
        pantry: 'dry',
        isPreLeased: 'maybe',
        locatedNear: ['entrance', 'roof'],
        idealFor: ['Gym', 'gym', 42],
        constructionTypes: 'shed',
      }),
    );
    expect(loadDraft()).toMatchObject({
      buildingType: '',
      pantry: 'dry',
      isPreLeased: '',
      locatedNear: ['entrance'],
      idealFor: ['Gym'],
      constructionTypes: [],
    });
  });
});
