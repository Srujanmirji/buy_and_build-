import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { OwnedListing, PublicListing, StartListingDraftRequest, UpdateListingRequest } from '@buybuild/contracts/types';
import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { purposePatch } from '@buybuild/utils/listing-form/post-basics';
import {
  canLeave,
  draftPatch,
  errorsFor,
  lastStep,
  nextStep,
  previousStep,
  reachesProfile,
  pickDraft,
  pincodePatch,
  resumeStep,
  saveDraft,
  savePlan,
  wizardSteps,
  type DraftApi,
} from './draftFlow.ts';

const BASICS: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', purpose: 'rent', category: 'residential', propertyType: 'apartment' };
const LOCATED: OwnerListingDraft = { ...BASICS, pincode: '580020', city: 'Dharwad', state: 'Karnataka', locality: 'Vidyanagar' };

/** A fake server that records what it was sent. */
function fakeApi(fail?: 'update') {
  const calls: { start: StartListingDraftRequest[]; update: [string, UpdateListingRequest][]; remove: string[] } = {
    start: [],
    update: [],
    remove: [],
  };
  const api: DraftApi = {
    start: async (body) => {
      calls.start.push(body);
      return { id: `draft-${calls.start.length}` };
    },
    update: async (id, patch) => {
      calls.update.push([id, patch]);
      if (fail === 'update') throw new Error('Could not save your changes.');
      return null;
    },
    remove: async (id) => {
      calls.remove.push(id);
    },
  };
  return { api, calls };
}

/** The draft read back the way the server returns it (as the website's round-trip test does). */
function asOwned(draft: OwnerListingDraft, id = 'listing-1'): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const { relationship, unitNoPrivate, exactAddressPrivate, noBrokerResponses, isExclusive, shownBy, secondaryPhone, ...shown } = sent;
  return {
    listing: { ...shown, id, listingCode: 'PROP-2026-000001', isVerified: false, isAvailable: false, publishedAt: null } as PublicListing,
    status: 'draft',
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
  };
}

describe('step errors gate Next', () => {
  test('an empty basics step cannot be left, and says why', () => {
    assert.equal(canLeave('basics', EMPTY_DRAFT), false);
    const errors = errorsFor('basics', EMPTY_DRAFT);
    assert.ok(errors.role);
    assert.ok(errors.propertyType);
  });

  test('an agent must say how they were authorised', () => {
    assert.ok(errorsFor('basics', { ...BASICS, role: 'agent' }).agentMandate);
    assert.equal(canLeave('basics', { ...BASICS, role: 'agent', agentMandate: 'exclusive_agent' }), true);
  });

  test('location needs a pincode the lookup recognised, and a locality', () => {
    assert.equal(canLeave('location', { ...LOCATED, city: '' }), false);
    assert.ok(errorsFor('location', { ...LOCATED, locality: ' ' }).locality);
    assert.equal(canLeave('location', LOCATED), true);
  });

  test('a changed pincode forgets the old city, so it cannot pass on a stale one', () => {
    assert.equal(canLeave('location', { ...LOCATED, ...pincodePatch('58002') }), false);
    assert.deepEqual(pincodePatch('58 00-21x9'), { pincode: '580021', city: '', state: '' });
  });

  test('a home goes basics, location, details, pricing, then done', () => {
    assert.equal(nextStep('basics', BASICS), 'location');
    assert.equal(nextStep('location', BASICS), 'details');
    assert.equal(nextStep('details', BASICS), 'pricing');
    assert.equal(nextStep('pricing', BASICS), 'done');
    assert.equal(previousStep('pricing', BASICS), 'details');
    assert.equal(previousStep('basics', BASICS), null);
    assert.equal(lastStep(BASICS), 'pricing');
  });

  test('a kind whose questions come in M3 stops after the location', () => {
    const office: OwnerListingDraft = { ...BASICS, category: 'commercial', propertyType: 'commercial_office' };
    assert.equal(nextStep('location', office), 'done');
    assert.equal(lastStep(office), 'location');
  });
});

describe('saving', () => {
  test('leaving step 1 starts the draft, then sends the answers to it', async () => {
    const { api, calls } = fakeApi();
    const draft = { ...BASICS, propertyType: 'commercial_office' as const, category: 'commercial' as const, propertySubtype: 'ready_to_move' };
    const started: OwnerListingDraft[] = [];
    const saved = await saveDraft(draft, api, (s) => started.push(s));

    assert.deepEqual(calls.start, [{ purpose: 'rent', propertyType: 'commercial_office', relationship: 'owner', city: undefined, state: undefined }]);
    assert.equal(saved.serverId, 'draft-1');
    assert.equal(started[0]?.serverId, 'draft-1');
    assert.equal(calls.update.length, 1);
    const [id, patch] = calls.update[0]!;
    assert.equal(id, 'draft-1');
    // Never the fields a draft fixes for life, nor text these steps do not ask.
    for (const key of ['purpose', 'relationship', 'referralCode', 'title', 'description']) assert.equal(key in patch, false, key);
    assert.equal(patch.propertySubtype, 'ready_to_move');
  });

  test('leaving step 2 only patches the same draft, with the place', async () => {
    const { api, calls } = fakeApi();
    const first = await saveDraft(BASICS, api);
    await saveDraft({ ...first, pincode: '580020', city: 'Dharwad', state: 'Karnataka', locality: 'Vidyanagar' }, api);

    assert.equal(calls.start.length, 1);
    const [id, patch] = calls.update[1]!;
    assert.equal(id, 'draft-1');
    assert.equal(patch.pincode, '580020');
    assert.equal(patch.city, 'Dharwad');
    assert.equal(patch.localityPublic, 'Vidyanagar');
  });

  test('a failed edit keeps the started draft, so Retry does not start a second', async () => {
    const failing = fakeApi('update');
    let kept: OwnerListingDraft = BASICS;
    await assert.rejects(saveDraft(BASICS, failing.api, (s) => (kept = s)));
    assert.equal(kept.serverId, 'draft-1');
    assert.deepEqual(savePlan(kept), { kind: 'patch', id: 'draft-1' });
  });

  test('changing purpose replaces the draft, deleting the old one', async () => {
    const { api, calls } = fakeApi();
    const first = await saveDraft(BASICS, api);
    const changed = { ...first, ...purposePatch(first, 'sale') };
    assert.deepEqual(savePlan(changed), { kind: 'restart', deleteId: 'draft-1' });
    const second = await saveDraft(changed, api);
    assert.deepEqual(calls.remove, ['draft-1']);
    assert.equal(second.serverId, 'draft-2');
  });

  test('the patch carries no title even when a resumed draft has one', () => {
    assert.equal('title' in draftPatch({ ...LOCATED, title: 'Old title with 9876543210', serverId: 'x' }), false);
  });
});

describe('resuming', () => {
  test('the newest draft is the one carried on', () => {
    const listings = [
      { id: 'live', status: 'published', createdAt: '2026-12-12T00:00:00Z' },
      { id: 'old', status: 'draft', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'new', status: 'draft', createdAt: '2026-12-10T00:00:00Z' },
    ];
    assert.equal(pickDraft(listings), 'new');
    assert.equal(pickDraft(listings.filter((l) => l.status !== 'draft')), null);
  });

  test('a server draft comes back as the form, keyed so the next save only patches it', () => {
    const draft = fromOwnedListing(asOwned({ ...LOCATED, role: 'agent', agentMandate: 'authorized_agent' }, 'draft-9'));
    assert.equal(draft.serverId, 'draft-9');
    assert.equal(draft.role, 'agent');
    assert.equal(draft.agentMandate, 'authorized_agent');
    assert.equal(draft.locality, 'Vidyanagar');
    assert.deepEqual(savePlan(draft), { kind: 'patch', id: 'draft-9' });
    // A home's profile is asked in the app now, so it carries on there.
    assert.equal(resumeStep(draft), 'details');
  });

  test('a draft saved after step 1 resumes on the location step', () => {
    const draft = fromOwnedListing(asOwned(BASICS));
    assert.equal(resumeStep(draft), 'location');
    assert.equal(resumeStep(EMPTY_DRAFT), 'basics');
  });
});

/** A home with every required answer, for rent. */
const PROFILED: OwnerListingDraft = { ...LOCATED, bedrooms: '2', area: '1,050', price: '15,000' };

describe('which drafts the app asks a profile and price (M2)', () => {
  test('homes for rent or sale, whole or on sharing basis, go on; the rest wait for M3', () => {
    assert.equal(reachesProfile(BASICS), true);
    assert.equal(reachesProfile({ ...BASICS, occupancy: 'sharing' }), true);
    assert.equal(reachesProfile({ ...BASICS, purpose: 'sale', propertyType: 'villa' }), true);
    assert.equal(reachesProfile({ ...BASICS, occupancy: 'flatmates' }), false);
    assert.equal(reachesProfile({ ...BASICS, category: 'commercial', propertyType: 'commercial_shop' }), false);
    assert.equal(reachesProfile({ ...BASICS, category: 'plot', propertyType: 'plot' }), false);
    assert.equal(reachesProfile({ ...BASICS, category: 'pg', propertyType: 'pg' }), false);
    assert.deepEqual(wizardSteps({ ...BASICS, occupancy: 'flatmates' }), ['basics', 'location']);
  });
});

describe('the details step (M2)', () => {
  test('a home needs its bedrooms and built-up area', () => {
    const errors = errorsFor('details', LOCATED);
    assert.ok(errors.bedrooms);
    assert.ok(errors.area);
    assert.equal(canLeave('details', { ...LOCATED, bedrooms: '2', area: '1050' }), true);
  });

  test('every home kind leaves details on the same answers, for rent and sale', () => {
    for (const propertyType of ['villa', 'independent_house', 'farmhouse', 'builder_floor', 'other_residential'] as const) {
      for (const purpose of ['rent', 'sale'] as const) {
        const home = { ...PROFILED, propertyType, purpose };
        assert.deepEqual(errorsFor('details', home), {}, `${propertyType} for ${purpose}`);
        assert.deepEqual(errorsFor('pricing', home), {}, `${propertyType} for ${purpose}`);
      }
    }
  });

  test('carpet area above built-up, and a floor above the building, are refused', () => {
    const errors = errorsFor('details', { ...PROFILED, carpetArea: '2000', floor: '9', totalFloors: '4' });
    assert.ok(errors.carpetArea);
    assert.ok(errors.floor);
  });

  test('a fully furnished home lists at least three items', () => {
    const furnished = { ...PROFILED, furnishing: 'fully_furnished' as const, furnishingItems: { fan: 2 } };
    assert.ok(errorsFor('details', furnished).furnishingItems);
    assert.equal(canLeave('details', { ...furnished, furnishingItems: { fan: 2, ac: 1, bed: 1 } }), true);
  });

  test('a home under construction for sale needs its RERA number; for rent it is not asked', () => {
    const building = { ...PROFILED, purpose: 'sale' as const, possession: 'under_construction' as const };
    assert.ok(errorsFor('details', building).reraNumber);
    assert.equal(canLeave('details', { ...building, reraNumber: 'PRM/KA/RERA/1251' }), true);
  });

  test('a typed available-from date must be a real day', () => {
    assert.ok(errorsFor('details', { ...PROFILED, availableFrom: '31-01-2027' }).availableFrom);
    assert.equal(canLeave('details', { ...PROFILED, availableFrom: '2027-01-31' }), true);
  });

  test('the patch sends the profile in sq ft, with the bedrooms and furnishing items', () => {
    const patch = draftPatch({ ...PROFILED, areaUnit: 'sqyd', area: '100', furnishing: 'semi_furnished', furnishingItems: { fan: 3 } });
    assert.equal(patch.bedrooms, 2);
    assert.equal(patch.builtUpAreaSqft, 900);
    assert.equal(patch.areaUnit, 'sqyd');
    assert.equal(patch.furnishing, 'semi_furnished');
    assert.deepEqual(patch.furnishingItems, { fan: 3 });
  });
});

describe('the pricing step (M2)', () => {
  test('rent needs a monthly rent; a typed deposit must be rupees', () => {
    assert.ok(errorsFor('pricing', { ...PROFILED, price: '' }).price);
    assert.ok(errorsFor('pricing', { ...PROFILED, deposit: 'two months' }).deposit);
    assert.equal(canLeave('pricing', { ...PROFILED, deposit: '30,000' }), true);
  });

  test('sale needs an asking price; a typed booking amount must be rupees', () => {
    const sale = { ...PROFILED, purpose: 'sale' as const, price: '45,00,000' };
    assert.equal(canLeave('pricing', sale), true);
    assert.ok(errorsFor('pricing', { ...sale, price: '' }).price);
    assert.ok(errorsFor('pricing', { ...sale, bookingAmount: 'lots' }).bookingAmount);
  });

  test('money goes as whole paise: rent, deposit and maintenance', () => {
    const patch = draftPatch({ ...PROFILED, deposit: '30,000', maintenanceIncluded: 'no', maintenance: '2,500.50' });
    assert.equal(patch.monthlyRentPaise, 1_500_000);
    assert.equal(patch.securityDepositPaise, 3_000_000);
    assert.equal(patch.maintenancePaise, 250_050);
  });

  test("a sale's asking price and booking amount go as paise too", () => {
    const patch = draftPatch({ ...PROFILED, purpose: 'sale', price: '45,00,000', bookingAmount: '1,00,000' });
    assert.equal(patch.salePricePaise, 450_000_000);
    assert.equal(patch.monthlyRentPaise, undefined);
    assert.equal(patch.bookingAmountPaise, 10_000_000);
  });
});

describe('resuming across the four steps', () => {
  test('a home opens at its first unfinished step', () => {
    assert.equal(resumeStep(LOCATED), 'details');
    assert.equal(resumeStep({ ...PROFILED, price: '' }), 'pricing');
    assert.equal(resumeStep(PROFILED), 'done');
  });

  test('a home for sale opens at its price when only the price is missing', () => {
    const sale = { ...PROFILED, purpose: 'sale' as const, price: '' };
    assert.equal(resumeStep(sale), 'pricing');
    assert.equal(resumeStep({ ...sale, price: '45,00,000' }), 'done');
  });

  test('a flatmates rental stops after location, going forward and resuming', () => {
    const flatmates = { ...LOCATED, occupancy: 'flatmates' as const };
    assert.equal(nextStep('location', flatmates), 'done');
    assert.equal(resumeStep(flatmates), 'done');
  });

  test('a kind the app does not ask a profile yet is done once it is located', () => {
    assert.equal(resumeStep({ ...LOCATED, category: 'commercial', propertyType: 'commercial_office', propertySubtype: 'bare_shell' }), 'done');
  });
});
