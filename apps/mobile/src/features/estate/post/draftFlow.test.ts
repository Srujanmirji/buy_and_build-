import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type {
  OwnedListing,
  PublicListing,
  StartListingDraftRequest,
  UpdateListingRequest,
} from '@buybuild/contracts/types';
import { draftKey, fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import {
  EMPTY_DRAFT,
  toFields,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { purposePatch } from '@buybuild/utils/listing-form/post-basics';
import { areaUnitPatch } from '@buybuild/utils/listing-form/post-inputs';
import { MAX_TAGS, withTickedTags } from '@buybuild/utils/listing-form/post-branches';
import {
  CATEGORIES,
  MAX_PG_ROOMS,
  SUBTYPE_OPTIONS,
  addPgRoom,
} from '@buybuild/utils/listing-form/post-property';
import {
  asDraftKind,
  DRAFT_STEPS,
  LAST_STEP,
  beforeRestart,
  canLeave,
  draftPatch,
  errorsFor,
  firstProblem,
  nextStep,
  previousStep,
  asksWhichDraft,
  pickDraft,
  pincodePatch,
  resumeStep,
  saveDraft,
  savePlan,
  type DraftApi,
} from './draftFlow.ts';

const BASICS: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'rent',
  category: 'residential',
  propertyType: 'apartment',
};
const LOCATED: OwnerListingDraft = {
  ...BASICS,
  pincode: '580020',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
};

/** A fake server that records what it was sent. */
function fakeApi(fail?: 'update') {
  const calls: {
    start: StartListingDraftRequest[];
    update: [string, UpdateListingRequest][];
    remove: string[];
  } = {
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
  const {
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
    ...shown
  } = sent;
  return {
    listing: {
      ...shown,
      id,
      listingCode: 'PROP-2026-000001',
      isVerified: false,
      isAvailable: false,
      publishedAt: null,
    } as PublicListing,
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
    assert.equal(
      canLeave('basics', { ...BASICS, role: 'agent', agentMandate: 'exclusive_agent' }),
      true,
    );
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

  test('a home goes basics, location, details, pricing, photos, amenities, then the review, which posts', () => {
    assert.equal(nextStep('basics'), 'location');
    assert.equal(nextStep('location'), 'details');
    assert.equal(nextStep('details'), 'pricing');
    assert.equal(nextStep('pricing'), 'photos');
    assert.equal(nextStep('photos'), 'amenities');
    assert.equal(nextStep('amenities'), 'review');
    assert.equal(nextStep('review'), null);
    assert.equal(previousStep('review'), 'amenities');
    assert.equal(previousStep('amenities'), 'photos');
    assert.equal(previousStep('photos'), 'pricing');
    assert.equal(previousStep('basics'), null);
    assert.equal(LAST_STEP, 'review');
  });

  test('photos needs a title the server takes; amenities needs the ownership tick', () => {
    assert.ok(errorsFor('photos', LOCATED).title);
    assert.ok(errorsFor('photos', { ...LOCATED, title: 'Call 9876543210 now' }).title);
    assert.ok(
      errorsFor('photos', { ...LOCATED, title: 'Sunny flat', videoUrl: 'not a link' }).videoUrl,
    );
    assert.equal(canLeave('photos', { ...LOCATED, title: 'Sunny flat' }), true);
    assert.ok(errorsFor('amenities', LOCATED).isOwner);
    assert.equal(canLeave('amenities', { ...LOCATED, isOwner: true }), true);
  });
});

describe('saving', () => {
  test('leaving step 1 starts the draft, then sends the answers to it', async () => {
    const { api, calls } = fakeApi();
    const draft = {
      ...BASICS,
      propertyType: 'commercial_office' as const,
      category: 'commercial' as const,
      propertySubtype: 'ready_to_move',
    };
    const started: OwnerListingDraft[] = [];
    const saved = await saveDraft(draft, api, (s) => started.push(s));

    assert.deepEqual(calls.start, [
      {
        purpose: 'rent',
        propertyType: 'commercial_office',
        relationship: 'owner',
        city: undefined,
        state: undefined,
      },
    ]);
    assert.equal(saved.serverId, 'draft-1');
    assert.equal(started[0]?.serverId, 'draft-1');
    assert.equal(calls.update.length, 1);
    const [id, patch] = calls.update[0]!;
    assert.equal(id, 'draft-1');
    // Never the fields a draft fixes for life, nor text these steps do not ask.
    for (const key of ['purpose', 'relationship', 'referralCode', 'title', 'description'])
      assert.equal(key in patch, false, key);
    assert.equal(patch.propertySubtype, 'ready_to_move');
  });

  test('an emoji area or a rent over the limit waits on its step and never blocks another save', () => {
    const emoji = draftPatch({ ...LOCATED, locality: 'Vidyanagar 🏠' });
    assert.equal('localityPublic' in emoji, false);
    const rent = draftPatch({ ...LOCATED, purpose: 'rent', price: '20000000' }, 'location');
    assert.equal('monthlyRentPaise' in rent, false);
    assert.equal(rent.localityPublic, LOCATED.locality);
  });

  test('a landmark with a phone number is held back from the save, and the location step says why', () => {
    const draft = {
      ...BASICS,
      pincode: '580020',
      city: 'Dharwad',
      state: 'Karnataka',
      locality: 'Vidyanagar',
      landmark: 'Call 98450 12345',
      towerName: 'Tower B',
    };
    const patch = draftPatch(draft, 'location');
    assert.equal(patch.landmark, undefined);
    assert.equal(patch.towerName, 'Tower B');
    assert.match(errorsFor('location', draft).landmark ?? '', /from the landmark/);
  });

  test('leaving step 2 only patches the same draft, with the place', async () => {
    const { api, calls } = fakeApi();
    const first = await saveDraft(BASICS, api);
    await saveDraft(
      { ...first, pincode: '580020', city: 'Dharwad', state: 'Karnataka', locality: 'Vidyanagar' },
      api,
    );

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
    assert.equal(
      'title' in draftPatch({ ...LOCATED, title: 'Old title with 9876543210', serverId: 'x' }),
      false,
    );
    assert.equal(
      'title' in draftPatch({ ...LOCATED, title: 'Sunny flat', serverId: 'x' }, 'pricing'),
      false,
    );
  });

  test('from the photos step on, the title and description go, unless the server would refuse them', () => {
    const asked = {
      ...LOCATED,
      title: '  Sunny flat ',
      description: ' Near the park. ',
      serverId: 'x',
    };
    const patch = draftPatch(asked, 'photos');
    assert.equal(patch.title, 'Sunny flat');
    assert.equal(patch.description, 'Near the park.');
    // Emptied is sent as empty, so an old description is cleared.
    assert.equal(draftPatch({ ...asked, description: '' }, 'amenities').description, '');
    const refused = draftPatch(
      { ...asked, title: 'Call 9876543210', description: 'mail me@example.com' },
      'photos',
    );
    assert.equal('title' in refused, false);
    assert.equal('description' in refused, false);
  });

  test('saving from the photos step sends the title', async () => {
    const { api, calls } = fakeApi();
    await saveDraft(
      { ...LOCATED, title: 'Sunny flat', serverId: 'draft-1', serverKey: draftKey(LOCATED) },
      api,
      undefined,
      'photos',
    );
    assert.equal(calls.update.at(-1)?.[1].title, 'Sunny flat');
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

  test('a draft opened from My listings is the one carried on, while it is still a draft', () => {
    const listings = [
      { id: 'live', status: 'published', createdAt: '2026-12-12T00:00:00Z' },
      { id: 'old', status: 'draft', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'new', status: 'draft', createdAt: '2026-12-10T00:00:00Z' },
    ];
    assert.equal(pickDraft(listings, 'old'), 'old');
    // Posted since, or not this account's: the newest draft instead.
    assert.equal(pickDraft(listings, 'live'), 'new');
    assert.equal(pickDraft(listings, 'someone-else'), 'new');
  });

  test('a draft nobody tapped is offered, not opened', () => {
    const saved = { ...EMPTY_DRAFT, serverId: 'new' };
    assert.equal(asksWhichDraft(saved), true);
    assert.equal(asksWhichDraft(saved, 'gone'), true);
    assert.equal(asksWhichDraft(saved, 'new'), false);
    assert.equal(asksWhichDraft(null), false);
  });

  test('a server draft comes back as the form, keyed so the next save only patches it', () => {
    const draft = fromOwnedListing(
      asOwned({ ...LOCATED, role: 'agent', agentMandate: 'authorized_agent' }, 'draft-9'),
    );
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

describe('the details step (M2)', () => {
  test('a home needs its bedrooms and built-up area', () => {
    const errors = errorsFor('details', LOCATED);
    assert.ok(errors.bedrooms);
    assert.ok(errors.area);
    assert.equal(canLeave('details', { ...LOCATED, bedrooms: '2', area: '1050' }), true);
  });

  test('every home kind leaves details on the same answers, for rent and sale', () => {
    for (const propertyType of [
      'villa',
      'independent_house',
      'farmhouse',
      'builder_floor',
      'other_residential',
    ] as const) {
      for (const purpose of ['rent', 'sale'] as const) {
        const home = { ...PROFILED, propertyType, purpose };
        assert.deepEqual(errorsFor('details', home), {}, `${propertyType} for ${purpose}`);
        assert.deepEqual(errorsFor('pricing', home), {}, `${propertyType} for ${purpose}`);
      }
    }
  });

  test('carpet area above built-up, and a floor above the building, are refused', () => {
    const errors = errorsFor('details', {
      ...PROFILED,
      carpetArea: '2000',
      floor: '9',
      totalFloors: '4',
    });
    assert.ok(errors.carpetArea);
    assert.ok(errors.floor);
  });

  test('a fully furnished home lists at least three items', () => {
    const furnished = {
      ...PROFILED,
      furnishing: 'fully_furnished' as const,
      furnishingItems: { fan: 2 },
    };
    assert.ok(errorsFor('details', furnished).furnishingItems);
    assert.equal(
      canLeave('details', { ...furnished, furnishingItems: { fan: 2, ac: 1, bed: 1 } }),
      true,
    );
  });

  test('a home under construction for sale needs its RERA number; for rent it is not asked', () => {
    const building = {
      ...PROFILED,
      purpose: 'sale' as const,
      possession: 'under_construction' as const,
    };
    assert.ok(errorsFor('details', building).reraNumber);
    assert.equal(canLeave('details', { ...building, reraNumber: 'PRM/KA/RERA/1251' }), true);
  });

  test('a typed available-from date must be a real day', () => {
    assert.ok(errorsFor('details', { ...PROFILED, availableFrom: '31-01-2027' }).availableFrom);
    assert.equal(canLeave('details', { ...PROFILED, availableFrom: '2027-01-31' }), true);
  });

  test('the patch sends the profile in sq ft, with the bedrooms and furnishing items', () => {
    const patch = draftPatch({
      ...PROFILED,
      areaUnit: 'sqyd',
      area: '100',
      furnishing: 'semi_furnished',
      furnishingItems: { fan: 3 },
    });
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
    const patch = draftPatch({
      ...PROFILED,
      deposit: '30,000',
      maintenanceIncluded: 'no',
      maintenance: '2,500.50',
    });
    assert.equal(patch.monthlyRentPaise, 1_500_000);
    assert.equal(patch.securityDepositPaise, 3_000_000);
    assert.equal(patch.maintenancePaise, 250_050);
  });

  test("a sale's asking price and booking amount go as paise too", () => {
    const patch = draftPatch({
      ...PROFILED,
      purpose: 'sale',
      price: '45,00,000',
      bookingAmount: '1,00,000',
    });
    assert.equal(patch.salePricePaise, 450_000_000);
    assert.equal(patch.monthlyRentPaise, undefined);
    assert.equal(patch.bookingAmountPaise, 10_000_000);
  });
});

/** The photos and amenities steps answered. */
const FINISHED: Partial<OwnerListingDraft> = { title: 'Sunny flat in Vidyanagar', isOwner: true };

describe('resuming across the seven steps', () => {
  test('a home opens at its first unfinished step', () => {
    assert.equal(resumeStep(LOCATED), 'details');
    assert.equal(resumeStep({ ...PROFILED, price: '' }), 'pricing');
    assert.equal(resumeStep(PROFILED), 'photos');
    assert.equal(resumeStep({ ...PROFILED, title: FINISHED.title! }), 'amenities');
    assert.equal(resumeStep({ ...PROFILED, ...FINISHED }), 'review');
  });

  test('a home for sale opens at its price when only the price is missing', () => {
    const sale = { ...PROFILED, ...FINISHED, purpose: 'sale' as const, price: '' };
    assert.equal(resumeStep(sale), 'pricing');
    assert.equal(resumeStep({ ...sale, price: '45,00,000' }), 'review');
  });

  test('a saved draft read back asks for the ownership tick again, as the website does', () => {
    const resumed = fromOwnedListing(asOwned({ ...PROFILED, ...FINISHED }, 'draft-3'));
    assert.equal(resumed.title, FINISHED.title);
    assert.equal(resumeStep(resumed), 'amenities');
  });
});

const RENT = { ...LOCATED };
const OFFICE: OwnerListingDraft = {
  ...RENT,
  category: 'commercial',
  propertyType: 'commercial_office',
  propertySubtype: 'ready_to_move',
  area: '2,000',
  price: '1,20,000',
};
const SHOP: OwnerListingDraft = {
  ...RENT,
  purpose: 'sale',
  category: 'commercial',
  propertyType: 'commercial_shop',
  propertySubtype: 'shop',
  area: '400',
  price: '85,00,000',
};
const PLOT_BASE: OwnerListingDraft = {
  ...RENT,
  purpose: 'sale',
  category: 'plot',
  propertyType: 'plot',
  state: 'Rajasthan',
  price: '30,00,000',
};
/** Two bigha in Rajasthan, where a bigha is usually 27,225 sq ft. */
const PLOT: OwnerListingDraft = {
  ...PLOT_BASE,
  ...areaUnitPatch(PLOT_BASE, 'bigha'),
  area: '2',
  propertySubtype: 'residential',
};
const PG_BASE: OwnerListingDraft = { ...RENT, category: 'pg', propertyType: 'pg' };
const [ROOM_A, ROOM_B] = addPgRoom(addPgRoom([]));
const PG: OwnerListingDraft = {
  ...PG_BASE,
  pgFor: 'women',
  pgRooms: [
    { ...ROOM_A!, rent: '9,000', totalBeds: '10' },
    { ...ROOM_B!, rent: '12,500.50', hasAc: true },
  ],
};
const FLATMATES: OwnerListingDraft = {
  ...PROFILED,
  occupancy: 'flatmates',
  flatmateRoomType: 'private_room',
  flatmateRoomFeatures: ['attached_bathroom'],
};

describe('every kind reaches its profile and price (M3)', () => {
  test('every property kind of every category, flatmates too, goes on from the location to details', () => {
    assert.deepEqual(DRAFT_STEPS, [
      'basics',
      'location',
      'details',
      'pricing',
      'photos',
      'amenities',
      'review',
    ]);
    assert.equal(nextStep('location'), 'details');
    for (const category of CATEGORIES) {
      for (const type of category.types) {
        const propertySubtype = SUBTYPE_OPTIONS[type.value]?.options[0]?.value ?? '';
        const draft = {
          ...LOCATED,
          category: category.id,
          propertyType: type.value,
          propertySubtype,
        };
        assert.equal(resumeStep(draft), 'details', type.value);
      }
    }
    assert.equal(resumeStep({ ...LOCATED, occupancy: 'flatmates' }), 'details');
  });

  test('an office for rent needs its area and rent; the lease terms are checked', () => {
    assert.ok(errorsFor('details', { ...OFFICE, area: '' }).area);
    assert.equal(canLeave('details', OFFICE), true);
    assert.ok(errorsFor('pricing', { ...OFFICE, price: '' }).price);
    assert.ok(errorsFor('details', { ...OFFICE, seatsMin: '50', seatsMax: '10' }).seatsMax);
    assert.equal(canLeave('pricing', OFFICE), true);
  });

  test("an office's patch: seats, rent as paise, lease length and increase", () => {
    const patch = draftPatch({
      ...OFFICE,
      seatsMin: '20',
      seatsMax: '40',
      leaseDuration: '5',
      rentEscalation: '7.5',
      isDepositNegotiable: true,
      isDgUpsIncluded: 'yes',
      idealFor: ['Startup'],
    });
    assert.equal(patch.builtUpAreaSqft, 2000);
    assert.equal(patch.monthlyRentPaise, 12_000_000);
    assert.equal(patch.seatsMin, 20);
    assert.equal(patch.seatsMax, 40);
    assert.equal(patch.leaseDurationYears, 5);
    assert.equal(patch.rentEscalationBp, 750);
    assert.equal(patch.isDepositNegotiable, true);
    assert.equal(patch.isDgUpsIncluded, true);
    assert.equal(patch.idealFor?.[0], 'Startup');
  });

  test("an office's ideal-for tags stop at the limit: a tick past it is dropped", () => {
    const full = Array.from({ length: MAX_TAGS }, (_, i) => `Tag ${i}`);
    const idealFor = withTickedTags(full, ['Startup'], ['Startup']);
    assert.deepEqual(idealFor, full);
    assert.equal(draftPatch({ ...OFFICE, idealFor }).idealFor?.length, MAX_TAGS);
  });

  test('a shop for sale: pre-leased rent goes as paise, a bad return is refused', () => {
    assert.equal(canLeave('details', SHOP), true);
    assert.equal(canLeave('pricing', SHOP), true);
    assert.ok(errorsFor('pricing', { ...SHOP, isPreLeased: 'no', expectedRoi: '45' }).expectedRoi);
    const patch = draftPatch({
      ...SHOP,
      isPreLeased: 'yes',
      currentLeaseRent: '60,000',
      leaseYearsRemaining: '3',
      entranceWidthFt: '12',
    });
    assert.equal(patch.salePricePaise, 850_000_000);
    assert.equal(patch.currentLeaseRentPaise, 6_000_000);
    assert.equal(patch.entranceWidthFt, 12);
  });

  test('a plot for sale in bigha needs its area; it goes as sq ft by the local bigha', () => {
    assert.equal(PLOT.bighaSqft, '27225');
    assert.ok(errorsFor('details', { ...PLOT, area: '' }).area);
    assert.ok(errorsFor('details', { ...PLOT, bighaSqft: '' }).bighaSqft);
    assert.equal(canLeave('details', PLOT), true);
    assert.equal(canLeave('pricing', PLOT), true);
    const patch = draftPatch({ ...PLOT, plotLength: '120', plotBreadth: '90' });
    assert.equal(patch.plotAreaSqft, 54_450);
    assert.equal(patch.builtUpAreaSqft, undefined);
    assert.equal(patch.areaUnit, 'bigha');
    assert.equal(patch.salePricePaise, 300_000_000);
  });

  test('a PG needs who it is for and a rent on every room; it has no price of its own', () => {
    const errors = errorsFor('details', PG_BASE);
    assert.ok(errors.pgFor);
    assert.ok(errors.pgRooms);
    assert.ok(errorsFor('details', { ...PG, pgRooms: [{ ...ROOM_A!, rent: '' }] }).pgRooms);
    assert.ok(
      errorsFor('details', { ...PG, pgRooms: [{ ...ROOM_A!, rent: '9000', totalBeds: '0' }] })
        .pgRooms,
    );
    assert.equal(canLeave('details', PG), true);
    assert.equal(canLeave('pricing', PG), true);
    assert.ok(errorsFor('pricing', { ...PG, moveInCharge: 'some' }).moveInCharge);
  });

  test("a PG's two rooms go with their rents as paise; the listing's rent is the cheapest bed", () => {
    const patch = draftPatch(PG);
    assert.equal(patch.pgRoomOptions?.length, 2);
    assert.equal(patch.pgRoomOptions?.[0]?.rentPaise, 900_000);
    assert.equal(patch.pgRoomOptions?.[0]?.totalBeds, 10);
    assert.equal(patch.pgRoomOptions?.[1]?.rentPaise, 1_250_050);
    assert.equal(patch.pgRoomOptions?.[1]?.hasAc, true);
    assert.equal(patch.monthlyRentPaise, 900_000);
    assert.equal(patch.builtUpAreaSqft, undefined);
  });

  test('rooms stop at the cap, each with its own id', () => {
    let rooms = addPgRoom([]);
    for (let i = 0; i < MAX_PG_ROOMS + 2; i += 1) rooms = addPgRoom(rooms);
    assert.equal(rooms.length, MAX_PG_ROOMS);
    assert.equal(new Set(rooms.map((room) => room.id)).size, MAX_PG_ROOMS);
  });

  test("a flatmates room is a home's details, with the room on offer sent", () => {
    assert.equal(canLeave('details', FLATMATES), true);
    assert.equal(canLeave('pricing', FLATMATES), true);
    const patch = draftPatch(FLATMATES);
    assert.equal(patch.flatmateRoomType, 'private_room');
    assert.deepEqual(patch.flatmateRoomFeatures, ['attached_bathroom']);
    assert.equal(patch.monthlyRentPaise, 1_500_000);
  });
});

describe('resuming every kind across the four steps (M3)', () => {
  const cases: [
    string,
    OwnerListingDraft,
    Partial<OwnerListingDraft>,
    Partial<OwnerListingDraft>,
  ][] = [
    ['office for rent', OFFICE, { area: '' }, { price: '' }],
    ['shop for sale', SHOP, { area: '' }, { price: '' }],
    ['plot for sale', PLOT, { area: '' }, { price: '' }],
    [
      'PG',
      PG,
      { pgFor: '' },
      { foodCharge: 'x', meals: ['breakfast'], foodCharges: 'fixed_monthly' },
    ],
    ['flatmates room', FLATMATES, { bedrooms: '' }, { price: '' }],
  ];
  for (const [name, priced, noDetails, noPricing] of cases) {
    test(`a ${name} opens at details, then pricing, then photos, then the end`, () => {
      const done = { ...priced, ...FINISHED };
      assert.equal(resumeStep({ ...done, ...noDetails }), 'details');
      assert.equal(resumeStep({ ...done, ...noPricing }), 'pricing');
      assert.equal(resumeStep(priced), 'photos');
      assert.equal(resumeStep(done), 'review');
    });
  }

  test('a saved PG read back from the server keeps both rooms and carries on at the ownership tick', () => {
    const resumed = fromOwnedListing(asOwned({ ...PG, ...FINISHED }, 'pg-1'));
    assert.equal(resumed.pgRooms.length, 2);
    assert.notEqual(resumed.pgRooms[0]?.id, resumed.pgRooms[1]?.id);
    assert.equal(resumeStep(resumed), 'amenities');
  });
});

describe('the review step (M5)', () => {
  const READY = { ...PROFILED, ...FINISHED };

  test('a draft with bad visit times or second number resumes at the review, which says why', () => {
    const badTimes = {
      ...READY,
      visitDays: 'weekdays' as const,
      visitAllDay: false,
      visitFrom: '18:00',
      visitTo: '10:00',
    };
    assert.equal(resumeStep(badTimes), 'review');
    assert.ok(errorsFor('review', badTimes).visitTo);
    assert.equal(canLeave('review', { ...badTimes, visitFrom: '10:00', visitTo: '18:00' }), true);
  });

  test('the second number may not be the one the account signs in with', () => {
    const second = { ...READY, secondaryPhone: '98450 12345' };
    assert.equal(canLeave('review', second), true);
    assert.ok(errorsFor('review', second, '+919845012345').secondaryPhone);
  });

  test('leaving the review sends its answers: visits, who shows it, the second number, agents', () => {
    const patch = draftPatch(
      {
        ...READY,
        visitDays: 'weekends',
        visitAllDay: true,
        shownBy: 'tenant',
        secondaryPhone: '9845012345',
        noBrokerResponses: true,
      },
      'review',
    );
    assert.deepEqual(patch.visitAvailability, { days: 'weekends', allDay: true });
    assert.equal(patch.shownBy, 'tenant');
    assert.ok(String(patch.secondaryPhone).endsWith('9845012345'));
    assert.equal(patch.shareWithAgents, false);
  });
});

describe('keeping the draft as it was', () => {
  const saved: OwnerListingDraft = {
    ...LOCATED,
    serverId: 'draft-1',
    serverKey: draftKey(LOCATED),
  };
  const selling = { ...saved, ...purposePatch(saved, 'sale') };

  test('the answers before the change that would replace the draft are noted', () => {
    assert.equal(beforeRestart(null, saved, selling), saved);
  });

  test('later changes do not overwrite them, so keeping goes back past every one', () => {
    const agent = { ...selling, role: 'agent' as const, agentMandate: 'authorized_agent' as const };
    const held = beforeRestart(beforeRestart(null, saved, selling), selling, agent);
    assert.equal(held, saved);
    assert.equal(savePlan(held ?? agent).kind, 'patch');
  });

  test('a change the draft can take notes nothing', () => {
    assert.equal(beforeRestart(null, saved, { ...saved, price: '12000' }), null);
    assert.equal(beforeRestart(null, BASICS, { ...BASICS, purpose: 'sale' }), null);
  });
});

test('a location answer saved, then rubbed out, is cleared on the draft', async () => {
  const held: Record<string, unknown> = {};
  const api = {
    start: async () => ({ id: 'draft-1' }),
    // As the server does: a field left out keeps what it had.
    update: async (_id: string, patch: UpdateListingRequest) =>
      Object.assign(held, JSON.parse(JSON.stringify(patch))),
    remove: async () => undefined,
  };
  const typed = { directions: 'Flat 404, second left', towerName: 'Tower B', unitNoPrivate: '12' };
  const saved = await saveDraft({ ...LOCATED, ...typed }, api, undefined, 'location');
  await saveDraft(
    { ...saved, directions: '', towerName: '', unitNoPrivate: '' },
    api,
    undefined,
    'review',
  );
  for (const key of Object.keys(typed)) assert.equal(held[key], '', key);
});

test('a link may name the kind a new listing starts as, and nothing else', () => {
  assert.equal(asDraftKind('plot'), 'plot');
  assert.equal(asDraftKind('pg'), undefined);
  assert.equal(asDraftKind(['plot']), undefined);
  assert.equal(asDraftKind(undefined), undefined);
});

describe('the problem named when Next is refused', () => {
  const errors = errorsFor('basics', EMPTY_DRAFT);
  const [first = '', second = ''] = Object.values(errors);

  test('it is the highest on the page, whatever order the errors come in', () => {
    assert.equal(firstProblem(errors, [second, first]), second);
  });

  test('once that one is fixed, the next one down is named', () => {
    assert.equal(firstProblem({ role: first }, [second, first]), first);
  });

  test('a problem the page shows no words for is still named', () => {
    assert.equal(firstProblem(errors, []), first);
    assert.equal(firstProblem({}, [first]), undefined);
  });
});
