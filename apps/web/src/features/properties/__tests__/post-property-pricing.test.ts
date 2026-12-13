import { describe, expect, test } from 'vitest';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { BIGHA_SQFT_BY_STATE, bighaDefault, fromSqft, inSqft } from '@buybuild/utils/listing-form/land-units';
import { brokerageBp, depositFor, depositMonthsOf, unitForCategory } from '@buybuild/utils/listing-form/post-terms';
import { EMPTY_DRAFT, postSteps, stepErrors, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { loadDraft, saveDraft } from '../post-draft-storage';

/**
 * The home details and the price-and-terms step (onboarding PR 3): each
 * answer is sent only where the server takes it, so a listing is never
 * refused at the last step for a term that does not fit it.
 */
const BASE: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  title: 'A listing worth reading',
  category: 'residential',
  propertyType: 'apartment',
  bedrooms: '3',
  area: '1400',
};
const SALE: OwnerListingDraft = { ...BASE, purpose: 'sale', transactionType: 'resale', price: '6500000' };
const RENT: OwnerListingDraft = { ...BASE, purpose: 'rent', price: '18000' };
const AGENT = { role: 'agent', agentMandate: 'authorized_agent' } as const;

/** Every sale-only and rent-only term filled in, to see which survive. */
const ALL_TERMS: Partial<OwnerListingDraft> = {
  priceDisplay: 'onwards',
  priceIncludes: ['plc'],
  expectedRental: '20000',
  isUnderLoan: 'yes',
  parkingCharges: 'included',
  paintingCharges: 'none',
  utilitiesIncluded: ['water'],
  rentOffers: ['free_painting'],
  rentMode: 'rent',
};

const sent = (draft: OwnerListingDraft) => toListingRequest(toFields(draft));

describe('sale terms and rent terms never cross', () => {
  test('a sale sends its own terms and none of a rental', () => {
    const request = sent({ ...SALE, ...ALL_TERMS });

    expect(request).toMatchObject({
      priceDisplay: 'onwards',
      priceIncludes: ['plc'],
      expectedRentalPaise: 20_000_00,
      isUnderLoan: true,
    });
    for (const key of ['parkingCharges', 'paintingCharges', 'utilitiesIncluded', 'rentOffers', 'rentMode', 'occupancy']) {
      expect(request).not.toHaveProperty(key, expect.anything());
    }
  });

  test('a rental sends its own terms and none of a sale', () => {
    const request = sent({ ...RENT, ...ALL_TERMS });

    expect(request).toMatchObject({
      parkingCharges: 'included',
      paintingCharges: 'none',
      utilitiesIncluded: ['water'],
      rentOffers: ['free_painting'],
      rentMode: 'rent',
    });
    for (const key of ['priceDisplay', 'priceIncludes', 'expectedRentalPaise', 'isUnderLoan']) {
      expect(request).not.toHaveProperty(key, expect.anything());
    }
  });

  test('rent or lease is asked of a home only', () => {
    const shop = { ...RENT, ...ALL_TERMS, category: 'commercial', propertyType: 'commercial_shop' } as const;
    expect(sent(shop)).not.toHaveProperty('rentMode', expect.anything());
  });
});

describe('who is posting decides brokerage and "no brokers"', () => {
  test('brokerage is an agent or builder term, as basis points', () => {
    expect(sent({ ...SALE, ...AGENT, brokerage: '1.5' }).brokerageBp).toBe(150);
    expect(sent({ ...SALE, role: 'builder', brokerage: '0' }).brokerageBp).toBe(0);
    expect(sent({ ...SALE, brokerage: '1.5' })).not.toHaveProperty('brokerageBp', expect.anything());
  });

  test('brokerage outside 0–10% or with more than two decimals is an error', () => {
    expect(brokerageBp('2.25')).toBe(225);
    expect(brokerageBp('10')).toBe(1000);
    expect(brokerageBp('')).toBeUndefined();
    for (const bad of ['10.5', '1.555', 'abc', '-1', '1.']) expect(brokerageBp(bad)).toBeNull();
    expect(stepErrors('pricing', { ...SALE, ...AGENT, brokerage: '12' }).brokerage).toMatch(/0 to 10/);
    expect(stepErrors('pricing', { ...SALE, brokerage: '12' }).brokerage).toBeUndefined();
  });

  test('only an owner turns brokers away', () => {
    expect(sent({ ...RENT, noBrokerResponses: true }).noBrokerResponses).toBe(true);
    expect(sent({ ...RENT, ...AGENT, noBrokerResponses: true })).not.toHaveProperty('noBrokerResponses', expect.anything());
  });

  test('"No brokerage" is an agent\'s offer, and cannot sit beside a brokerage', () => {
    expect(sent({ ...RENT, rentOffers: ['zero_brokerage', 'free_painting'] }).rentOffers).toEqual(['free_painting']);
    expect(sent({ ...RENT, ...AGENT, rentOffers: ['zero_brokerage'] }).rentOffers).toEqual(['zero_brokerage']);
    expect(stepErrors('pricing', { ...RENT, ...AGENT, rentOffers: ['zero_brokerage'], brokerage: '1' }).brokerage).toMatch(/no brokerage/);
    expect(stepErrors('pricing', { ...RENT, ...AGENT, rentOffers: ['zero_brokerage'], brokerage: '0' }).brokerage).toBeUndefined();
  });
});

describe('questions that do not apply are not sent', () => {
  test('no parking: no parking charges, and no car parking in the price', () => {
    expect(sent({ ...RENT, parking: 'none', parkingCharges: 'separate' })).not.toHaveProperty('parkingCharges', expect.anything());
    expect(sent({ ...RENT, parkingCharges: 'separate' }).parkingCharges).toBe('separate');
    expect(sent({ ...SALE, parking: 'two_wheeler', priceIncludes: ['car_parking', 'plc'] }).priceIncludes).toEqual(['plc']);
  });

  test('club membership in the price is not charged again', () => {
    expect(sent({ ...SALE, priceIncludes: ['club_membership'], membershipCharge: '50000' })).not.toHaveProperty(
      'membershipChargePaise',
      expect.anything(),
    );
    expect(sent({ ...SALE, membershipCharge: '50000' }).membershipChargePaise).toBe(50_000_00);
  });
});

describe('price and terms', () => {
  test('a sale shown as negotiable is negotiable; the old checkbox is a rental thing', () => {
    expect(sent({ ...SALE, priceDisplay: 'negotiable' }).isPriceNegotiable).toBe(true);
    expect(sent({ ...SALE, priceDisplay: 'fixed', isNegotiable: true })).not.toHaveProperty('isPriceNegotiable', true);
  });

  test('a sale saved before "show the price as" comes back as negotiable', () => {
    saveDraft({ ...SALE, isNegotiable: true, priceDisplay: '' });
    expect(loadDraft().priceDisplay).toBe('negotiable');
    saveDraft({ ...RENT, isNegotiable: true, priceDisplay: '' });
    expect(loadDraft().priceDisplay).toBe('');
  });

  test('the maintenance period goes with an amount, monthly unless said', () => {
    expect(sent({ ...RENT, maintenance: '2000' }).maintenancePeriod).toBe('monthly');
    expect(sent({ ...RENT, maintenance: '6000', maintenancePeriod: 'quarterly' }).maintenancePeriod).toBe('quarterly');
    expect(sent({ ...RENT, maintenancePeriod: 'yearly' })).not.toHaveProperty('maintenancePeriod', expect.anything());
    expect(sent({ ...RENT, maintenanceIncluded: 'none', maintenancePeriod: 'yearly' })).toMatchObject({
      maintenancePaise: 0,
    });
    expect(sent({ ...RENT, maintenanceIncluded: 'none', maintenancePeriod: 'yearly' }).maintenancePeriod).toBeUndefined();
  });

  test('money on the pricing step must read as rupees', () => {
    const errors = stepErrors('pricing', { ...SALE, expectedRental: 'twenty', membershipCharge: '5k', price: '' });
    expect(errors).toMatchObject({
      price: 'Enter the asking price.',
      expectedRental: expect.stringMatching(/rupees/),
      membershipCharge: expect.stringMatching(/rupees/),
    });
  });

  test('deposit chips fill in months of rent, and the typed rupees stay the answer', () => {
    expect(depositFor(18_000_00, 2)).toBe('36000');
    // "None" fills 0 and stays chosen; 0 is a valid deposit.
    expect(depositFor(18_000_00, 0)).toBe('0');
    expect(depositMonthsOf('18000', '0')).toBe('0');
    expect(depositMonthsOf('18000', '')).toBe('');
    expect(stepErrors('pricing', { ...RENT, deposit: '0' })).not.toHaveProperty('deposit');
    expect(depositFor(12_500_50, 1)).toBe('12500.5');
    expect(depositMonthsOf('18,000', '1,08,000')).toBe('6');
    expect(depositMonthsOf('18000', '40000')).toBe('');
    expect(depositMonthsOf('', '40000')).toBe('');
  });

  test('a PG has the pricing step (PR 4b): its charges and brokers, none of a home\'s price terms', () => {
    const pg: OwnerListingDraft = { ...RENT, category: 'pg', propertyType: 'pg', brokerage: '5', noBrokerResponses: true };
    expect(postSteps(pg)).toHaveLength(7);
    expect(postSteps(pg)).toContain('pricing');
    expect(postSteps(RENT)).toContain('pricing');
    // No price of its own: the rooms carry it. A stale "No brokerage" offer is not held against it.
    expect(stepErrors('pricing', { ...pg, price: '', deposit: 'abc', rentOffers: ['zero_brokerage'] })).toEqual({});
    expect(stepErrors('pricing', { ...pg, moveInCharge: 'abc' })).toEqual({ moveInCharge: expect.any(String) });
    expect(stepErrors('pricing', { ...pg, role: 'agent', agentMandate: 'authorized_agent', brokerage: '11' })).toEqual({
      brokerage: expect.any(String),
    });
    const fields = toFields({ ...pg, parkingCharges: 'separate', membershipCharge: '100', utilitiesIncluded: ['water'], rentMode: 'rent' });
    expect(fields.parkingCharges).toBeUndefined();
    expect(fields.membershipChargePaise).toBeUndefined();
    expect(fields.utilitiesIncluded).toBeUndefined();
    expect(fields.rentMode).toBeUndefined();
    expect(fields.isPriceNegotiable).toBeUndefined();
    expect(fields.noBrokerResponses).toBe(true);
  });
});

describe('home details', () => {
  test('bedroom sizes: blank and one-sided rows are dropped, rows past the bedroom count too', () => {
    const request = sent({
      ...SALE,
      bedrooms: '2',
      bedroomSizes: [
        { length: '12', breadth: '' },
        { length: '11', breadth: '10' },
        { length: '10', breadth: '10' },
      ],
    });
    expect(request.bedroomSizes).toEqual([{ lengthFt: 11, breadthFt: 10 }]);
    expect(sent({ ...SALE, bedroomSizes: [{ length: '', breadth: '' }] })).not.toHaveProperty('bedroomSizes', expect.anything());
  });

  test('road width in metres is sent in whole feet, and out of range is an error', () => {
    expect(sent({ ...SALE, roadWidth: '12', roadWidthUnit: 'm' }).roadWidthFt).toBe(39);
    expect(sent({ ...SALE, roadWidth: '30' }).roadWidthFt).toBe(30);
    expect(stepErrors('details', { ...SALE, roadWidth: '2000' }).roadWidth).toBeDefined();
  });

  test('car spaces only with car parking; vacant, rented or new by what is said', () => {
    expect(sent({ ...SALE, parking: 'both', coveredParking: '1', openParking: '0' })).toMatchObject({
      coveredParking: 1,
      openParking: 0,
    });
    expect(sent({ ...SALE, parking: 'two_wheeler', coveredParking: '1' })).not.toHaveProperty('coveredParking', expect.anything());
    expect(sent({ ...SALE, transactionType: 'new', currentCondition: 'new' }).currentCondition).toBe('new');
    expect(sent({ ...SALE, currentCondition: 'new' })).not.toHaveProperty('currentCondition', expect.anything());
    expect(sent({ ...SALE, currentCondition: 'own_business' })).not.toHaveProperty('currentCondition', expect.anything());
  });

  test('a sale says when it is available too', () => {
    expect(sent({ ...SALE, availableFrom: '2027-01-01' }).availableFrom).toBe('2027-01-01');
  });
});

describe('area units', () => {
  test('the unit typed in is sent with the area in sq ft', () => {
    expect(sent({ ...SALE, areaUnit: 'sqyd', area: '200' })).toMatchObject({ areaUnit: 'sqyd', builtUpAreaSqft: 1800 });
    expect(sent(SALE).areaUnit).toBe('sqft');
  });

  test('land starts in sq yd unless the poster already typed an area in another unit', () => {
    expect(unitForCategory(EMPTY_DRAFT, 'plot')).toEqual({ areaUnit: 'sqyd' });
    expect(unitForCategory({ ...EMPTY_DRAFT, areaUnit: 'acre' }, 'plot')).toEqual({});
    expect(unitForCategory({ ...EMPTY_DRAFT, area: '1200' }, 'plot')).toEqual({});
    expect(unitForCategory(EMPTY_DRAFT, 'residential')).toEqual({});
  });

  test('land units convert to sq ft', () => {
    expect(inSqft('1', 'hectare')).toBe(107639);
    expect(inSqft('10', 'cents')).toBe(4356);
    expect(inSqft('4', 'marla')).toBe(1089);
  });

  test('a bigha uses the size the poster gives, with the state usual as the start', () => {
    expect(bighaDefault('Uttar Pradesh')).toBe(27000);
    expect(bighaDefault('WEST BENGAL')).toBe(BIGHA_SQFT_BY_STATE['West Bengal']);
    expect(bighaDefault('Karnataka')).toBeUndefined();
    expect(inSqft('2', 'bigha')).toBeUndefined();
    expect(inSqft('2', 'bigha', 14400)).toBe(28800);

    const land: OwnerListingDraft = { ...SALE, category: 'plot', propertyType: 'plot', bedrooms: '', areaUnit: 'bigha', area: '2' };
    expect(stepErrors('details', land).bighaSqft).toBe('Say how many sq ft a bigha is where the property is.');
    expect(sent({ ...land, bighaSqft: '27000' })).toMatchObject({ plotAreaSqft: 54000, areaUnit: 'bigha' });
    expect(sent({ ...land, bighaSqft: '27000' })).not.toHaveProperty('bighaSqft');
  });

  test('stored sq ft comes back in its unit as the shortest exact figure', () => {
    expect(fromSqft(65340, 'acre')).toBe('1.5');
    expect(inSqft(fromSqft(65341, 'acre'), 'acre')).toBe(65341);
    expect(fromSqft(1076, 'sqm')).toBe('100');
  });
});
