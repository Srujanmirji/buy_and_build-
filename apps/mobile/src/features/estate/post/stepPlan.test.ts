import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EMPTY_DRAFT, addPgRoom, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { DRAFT_STEPS, errorsFor } from './draftFlow.ts';
import { fixLine, furnishingNeed, hasRules, isOnRules, postKind, stepCopy, stepFields } from './stepPlan.ts';

const of = (patch: Partial<OwnerListingDraft>): OwnerListingDraft => ({ ...EMPTY_DRAFT, role: 'owner', purpose: 'rent', ...patch });

const FLAT = of({ category: 'residential', propertyType: 'apartment' });
const FLAT_SALE = of({ category: 'residential', propertyType: 'apartment', purpose: 'sale' });
const FLATMATE = of({ category: 'residential', propertyType: 'apartment', occupancy: 'flatmates' });
const PG = of({ category: 'pg', propertyType: 'pg' });
const PLOT = of({ category: 'plot', propertyType: 'plot', purpose: 'sale' });
const FARM = of({ category: 'plot', propertyType: 'agricultural' });
const OFFICE = of({ category: 'commercial', propertyType: 'commercial_office' });
const SHOP = of({ category: 'commercial', propertyType: 'commercial_shop' });
const WAREHOUSE = of({ category: 'commercial', propertyType: 'warehouse', purpose: 'sale' });
const ALL = { FLAT, FLAT_SALE, FLATMATE, PG, PLOT, FARM, OFFICE, SHOP, WAREHOUSE };

const has = (draft: OwnerListingDraft, step: (typeof DRAFT_STEPS)[number], ...keys: string[]) => {
  const fields: readonly string[] = stepFields(step, draft);
  return keys.filter((key) => fields.includes(key));
};

describe('which fields each kind shows', () => {
  test('names each kind', () => {
    assert.deepEqual(Object.values(ALL).map(postKind), ['home', 'home', 'flatmate', 'pg', 'plot', 'plot', 'office', 'shop', 'commercial']);
  });

  test('a home asks rooms and furnishing; land asks neither', () => {
    assert.deepEqual(has(FLAT, 'details', 'bedrooms', 'bathrooms', 'balconies', 'furnishing'), ['bedrooms', 'bathrooms', 'balconies', 'furnishing']);
    assert.deepEqual(has(PLOT, 'details', 'bedrooms', 'furnishing', 'carpetArea'), []);
    assert.deepEqual(has(PLOT, 'details', 'plotLength', 'plotBreadth', 'floorsAllowed', 'sewage'), ['plotLength', 'plotBreadth', 'floorsAllowed', 'sewage']);
    assert.deepEqual(has(FARM, 'details', 'floorsAllowed'), []);
  });

  test('a flatmate is asked about the room first', () => {
    assert.equal(stepFields('details', FLATMATE)[0], 'flatmateRoomType');
    assert.deepEqual(has(FLAT, 'details', 'flatmateRoomType'), []);
  });

  test('a PG asks rooms and charges, not a price', () => {
    assert.deepEqual(has(PG, 'details', 'pgFor', 'pgName', 'pgRooms', 'area'), ['pgFor', 'pgName', 'pgRooms']);
    assert.deepEqual(has(PG, 'pricing', 'price', 'pgRentIncludes', 'moveInCharge'), ['pgRentIncludes', 'moveInCharge']);
    assert.deepEqual(has(PG, 'photos', 'floorPlans'), []);
  });

  test('shop, office and warehouse each ask their own things', () => {
    assert.deepEqual(has(SHOP, 'details', 'entranceWidthFt', 'locatedNear', 'seatsMin'), ['entranceWidthFt', 'locatedNear']);
    assert.deepEqual(has(OFFICE, 'details', 'entranceWidthFt', 'seatsMin', 'cabins'), ['seatsMin', 'cabins']);
    assert.deepEqual(has(WAREHOUSE, 'details', 'ceilingHeightFt', 'seatsMin', 'bedrooms'), ['ceilingHeightFt']);
    assert.deepEqual(has(OFFICE, 'pricing', 'leaseDuration', 'isPreLeased', 'rentMode'), ['leaseDuration']);
    assert.deepEqual(has(WAREHOUSE, 'pricing', 'leaseDuration', 'isPreLeased', 'expectedRoi'), ['isPreLeased', 'expectedRoi']);
  });

  test('rent and sale price their own way', () => {
    assert.deepEqual(has(FLAT, 'pricing', 'deposit', 'rentMode', 'bookingAmount', 'priceDisplay'), ['deposit', 'rentMode']);
    assert.deepEqual(has(FLAT_SALE, 'pricing', 'deposit', 'rentMode', 'bookingAmount', 'priceDisplay'), ['bookingAmount', 'priceDisplay']);
  });

  test('brokerage is asked of agents and builders only', () => {
    assert.deepEqual(has(FLAT, 'pricing', 'brokerage'), []);
    assert.deepEqual(has({ ...FLAT, role: 'agent' }, 'pricing', 'brokerage'), ['brokerage']);
  });

  test('a referral code is asked of agents and builders only', () => {
    assert.deepEqual(has(FLAT, 'basics', 'referralCode'), []);
    assert.deepEqual(has({ ...FLAT, role: 'builder' }, 'basics', 'referralCode'), ['referralCode']);
  });

  test('ownership is asked of a sale and of commercial space for rent, a loan only of a sale', () => {
    assert.deepEqual(has(FLAT, 'details', 'ownershipType', 'isUnderLoan'), []);
    for (const draft of [OFFICE, SHOP]) assert.deepEqual(has(draft, 'details', 'ownershipType', 'isUnderLoan'), ['ownershipType']);
    for (const draft of [FLAT_SALE, PLOT, WAREHOUSE]) assert.deepEqual(has(draft, 'details', 'ownershipType', 'isUnderLoan'), ['ownershipType', 'isUnderLoan']);
  });

  test('proof of ownership is on the review once there is a draft to hold it', () => {
    assert.deepEqual(has({ ...FLAT, serverId: 'draft-1' }, 'review', 'documents'), ['documents']);
    assert.deepEqual(has(FLAT, 'review', 'documents'), []);
  });

  test('every answer a rule can refuse is on that step', () => {
    for (const [name, base] of Object.entries(ALL)) {
      // Wrong answers everywhere the app lets someone type one.
      const wrong: OwnerListingDraft = {
        ...base,
        role: 'agent',
        referralCode: 'a-b',
        furnishing: 'fully_furnished',
        // A sale has no deposit field.
        ...(base.purpose === 'rent' ? { deposit: 'x' } : {}),
        // Land has no maintenance field.
        ...(base.category === 'plot' ? {} : { maintenance: 'x' }),
        moveInCharge: 'x',
        electricityCharge: 'x',
        foodCharge: 'x',
        meals: ['breakfast'],
        foodCharges: 'fixed_monthly',
        pgTotalBeds: '0',
        pgNoticeDays: '999',
        pgLockInDays: '999',
        pgRooms: addPgRoom([]),
        lockInMonths: '999',
        noticeMonths: '99',
        seatsMin: '0',
        floorsAllowed: '0',
        entranceWidthFt: '0',
        ceilingHeightFt: '0',
        rentEscalation: '999',
        // Sale-only amounts: a rental has no field to type them into.
        ...(base.purpose === 'sale' ? { bookingAmount: 'x', annualDues: 'x', expectedRental: 'x' } : {}),
        membershipCharge: 'x',
        brokerage: '99',
        visitDays: 'weekends',
        visitAllDay: false,
        secondaryPhone: '1',
        videoUrl: 'nope',
        availableFrom: 'soon',
        gateClosesAt: 'late',
      };
      for (const step of DRAFT_STEPS) {
        const fields: readonly string[] = stepFields(step, wrong);
        const missing = Object.keys(errorsFor(step, wrong)).filter((key) => !fields.includes(key));
        assert.deepEqual(missing, [], `${name} ${step}`);
      }
    }
  });
});

describe('step 6', () => {
  test('a rental and a PG keep amenities and rules; a sale has no rules', () => {
    for (const [draft, rule] of [[FLAT, 'pets'], [FLATMATE, 'pets'], [PG, 'guests']] as const) {
      assert.deepEqual(has(draft, 'amenities', 'amenities', rule), ['amenities', rule]);
      assert.equal(hasRules(draft), true);
      assert.equal(stepFields('amenities', draft).at(-1), 'isOwner');
    }
    assert.equal(hasRules(FLAT_SALE), false);
    assert.deepEqual(has(FLAT_SALE, 'amenities', 'amenities', 'pets', 'tenants'), ['amenities']);
  });
});

describe('step titles', () => {
  const title = (step: Exclude<(typeof DRAFT_STEPS)[number], 'review'>, draft: OwnerListingDraft) => stepCopy(step, draft).title;

  test('the photos step counts what is to be fixed, and says it', () => {
    assert.deepEqual(stepCopy('photos', FLAT, { problems: 2 }), { title: 'Two things to fix' });
    assert.equal(stepCopy('photos', FLAT, { problems: 1 }).title, 'One thing to fix');
    assert.equal(fixLine([5], { title: 'x' }), 'Fix photo 5 and the title to go on');
    assert.equal(fixLine([], {}), '');
    // One that can never go up has only Remove beside it.
    assert.equal(fixLine([3], {}, [3]), 'Remove photo 3 to go on');
    assert.equal(fixLine([3, 5], {}, [3, 5]), 'Remove photo 3 and photo 5 to go on');
    assert.equal(fixLine([3, 5], { title: 'x' }, [3]), 'Remove photo 3, then fix photo 5 and the title to go on');
  });

  test('a refused rule opens the rules page, and the owner’s word is on the last page', () => {
    assert.equal(isOnRules('lockInMonths', FLAT), true);
    assert.equal(isOnRules('ageYears', FLAT), false);
    assert.equal(isOnRules('isOwner', FLAT), true);
    assert.equal(isOnRules('isOwner', FLAT_SALE), false);
    assert.equal(stepCopy('amenities', PG, { isRules: true }).title, 'Set your PG rules');
  });

  test('the step asks in the words of the kind', () => {
    assert.equal(title('details', FLAT), 'How big is it?');
    assert.equal(title('details', FLATMATE), 'Which room is free?');
    assert.equal(title('details', PG), 'Tell us about the PG');
    assert.equal(title('details', PLOT), 'How big is the plot?');
    assert.equal(title('details', SHOP), 'How big is the shop?');
    assert.equal(title('details', OFFICE), 'How big is the space?');
    assert.equal(title('pricing', PG), 'What does the rent cover?');
    assert.equal(title('pricing', FLAT_SALE), 'What is your price?');
  });
});

describe('furnishing minimums', () => {
  test('agrees with the rule that stops the step, for 0 to 3 items', () => {
    for (const furnishing of ['semi_furnished', 'fully_furnished'] as const) {
      for (let count = 0; count <= 3; count += 1) {
        const items = Object.fromEntries(['fan', 'light', 'wardrobe'].slice(0, count).map((key) => [key, 1]));
        const draft = { ...FLAT, furnishing, furnishingItems: items };
        const need = furnishingNeed(draft);
        assert.equal(need?.picked, count);
        assert.equal(need?.isMet, errorsFor('details', draft).furnishingItems === undefined, `${furnishing} ${count}`);
      }
    }
    assert.equal(furnishingNeed({ ...FLAT, furnishing: 'semi_furnished' })?.min, 1);
    assert.equal(furnishingNeed({ ...FLAT, furnishing: 'fully_furnished' })?.min, 3);
  });

  test('claims no minimum where there is none', () => {
    assert.equal(furnishingNeed(FLAT), null);
    assert.equal(furnishingNeed({ ...FLAT, furnishing: 'unfurnished' }), null);
    assert.equal(furnishingNeed({ ...OFFICE, furnishing: 'fully_furnished' }), null);
    assert.equal(furnishingNeed({ ...PG, furnishing: 'fully_furnished' }), null);
  });
});
