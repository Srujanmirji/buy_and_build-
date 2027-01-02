import { describe, expect, test } from 'vitest';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import {
  EMPTY_REQUIREMENT_DRAFT,
  bandsFor,
  fromRequirement,
  intentPatch,
  requirementErrors,
  toPatch,
  toRequest,
  type RequirementDraft,
} from '../requirement-form';

const RENT: RequirementDraft = {
  ...EMPTY_REQUIREMENT_DRAFT,
  intent: 'rent',
  propertyTypes: ['apartment'],
  city: ' Pune ',
  localities: 'Baner, Aundh, Baner',
  budgetBand: '10k-25k',
  bedrooms: ['2', '3'],
  furnishing: ['semi_furnished'],
  note: ' Near the metro ',
};

const SAVED: MyBuyerRequirement = {
  id: '11111111-1111-4111-8111-111111111111',
  status: 'open',
  intent: 'buy',
  propertyTypes: ['apartment'],
  city: 'Pune',
  localities: ['Baner'],
  budgetMinPaise: 5_000_000_00,
  budgetMaxPaise: 10_000_000_00,
  bedrooms: [2],
  furnishing: [],
  possession: 'ready',
  contactPreference: 'in_app',
  responseCount: 0,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

describe('requirement form', () => {
  test('a number or address in the city or the localities is refused with the API\'s words', () => {
    expect(requirementErrors({ ...RENT, city: 'Pune 98450/12345' }).city).toBe(
      'Remove phone numbers, emails and links from the city; sellers reach you through Buy N Build.',
    );
    expect(requirementErrors({ ...RENT, localities: '98450, 12345' }).localities).toMatch(/from the localities/);
    expect(requirementErrors({ ...RENT, localities: 'Baner, rahul at gmail dot com' }).localities).toMatch(/from the localities/);
    expect(requirementErrors({ ...RENT, localities: 'Baner, Aundh Phase 2' }).localities).toBeUndefined();
    expect(requirementErrors({ ...RENT, localities: 'Baner 411045, Aundh 411007' }).localities).toBeUndefined();
  });

  test('a rent requirement is sent in paise, trimmed, with no blanks and no possession', () => {
    expect(requirementErrors(RENT)).toEqual({});
    expect(toRequest({ ...RENT, possession: 'ready' })).toEqual({
      intent: 'rent',
      propertyTypes: ['apartment'],
      city: 'Pune',
      localities: ['Baner', 'Aundh'],
      budgetMinPaise: 10_000_00,
      budgetMaxPaise: 25_000_00,
      bedrooms: [2, 3],
      furnishing: ['semi_furnished'],
      note: 'Near the metro',
      contactPreference: 'in_app',
    });
  });

  test('a sale band is paise too, and possession goes with buying only', () => {
    const buy = { ...RENT, intent: 'buy' as const, budgetBand: '50l-1cr', possession: 'ready' };
    expect(toRequest(buy)).toMatchObject({ budgetMinPaise: 5_000_000_00, budgetMaxPaise: 10_000_000_00, possession: 'ready' });
    expect(intentPatch('rent').possession).toBe('');
    expect(intentPatch('buy').budgetBand).toBe('all');
  });

  test('no budget leaves both budget fields out', () => {
    const request = toRequest({ ...RENT, budgetBand: 'all' });
    expect(request).not.toHaveProperty('budgetMinPaise');
    expect(request).not.toHaveProperty('budgetMaxPaise');
  });

  test('says what is missing or out of range', () => {
    const errors = requirementErrors({ ...EMPTY_REQUIREMENT_DRAFT, areaMin: '900', areaMax: '500', note: 'x'.repeat(1001) });
    expect(Object.keys(errors).sort()).toEqual(['areaMax', 'city', 'intent', 'note', 'propertyTypes']);
    expect(requirementErrors({ ...RENT, areaMin: 'abc' }).areaMin).toMatch(/whole number/);
    expect(requirementErrors({ ...RENT, localities: Array.from({ length: 11 }, (_, n) => `P${n}`).join(',') }).localities).toMatch(/up to 10/);
  });

  test('editing sends only what changed and cannot clear a saved budget or area', () => {
    const draft = fromRequirement(SAVED);
    expect(draft.budgetBand).toBe('50l-1cr');
    expect(toPatch(draft, SAVED)).toEqual({});
    expect(toPatch({ ...draft, city: 'Mumbai', bedrooms: [] }, SAVED)).toEqual({ city: 'Mumbai', bedrooms: [] });
    expect(bandsFor(draft).some((band) => band.id === 'all')).toBe(false);

    const unbounded = { ...draft, budgetBand: '2.5cr-plus' };
    expect(requirementErrors(unbounded, SAVED).budgetBand).toMatch(/cannot be removed/);
    expect(toPatch({ ...draft, budgetBand: 'under-50l' }, SAVED)).toEqual({ budgetMinPaise: 0, budgetMaxPaise: 5_000_000_00 });
    expect(requirementErrors({ ...draft, areaMin: '' }, { ...SAVED, areaMinSqft: 800 }).areaMin).toMatch(/cannot be cleared/);
  });

  test('a saved budget that matches no band is kept as its own choice', () => {
    const odd = { ...SAVED, budgetMinPaise: 7_000_000_00, budgetMaxPaise: 8_000_000_00 };
    const draft = fromRequirement(odd);
    expect(draft.budgetBand).toBe('saved');
    expect(toPatch(draft, odd)).toEqual({});
  });

  test('a plot sends no bedrooms or furnishing left from another kind', () => {
    const request = toRequest({ ...RENT, propertyTypes: ['plot'], bedrooms: ['2'], furnishing: ['unfurnished'] });
    expect(request).not.toHaveProperty('bedrooms');
    expect(request).not.toHaveProperty('furnishing');
    const office = toRequest({ ...RENT, propertyTypes: ['commercial_office'], furnishing: ['unfurnished'] });
    expect(office).not.toHaveProperty('bedrooms');
    expect(office.furnishing).toEqual(['unfurnished']);
  });

  test('editing a saved plot drops the bedrooms and furnishing it was posted with', () => {
    const plot: typeof SAVED = { ...SAVED, propertyTypes: ['plot'], bedrooms: [2], furnishing: ['unfurnished'] };
    expect(toPatch(fromRequirement(plot), plot)).toEqual({ bedrooms: [], furnishing: [] });
  });
});
