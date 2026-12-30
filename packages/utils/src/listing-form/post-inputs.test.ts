import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, stepErrors, type OwnerListingDraft } from './post-property.ts';
import {
  DEPOSIT_OPTIONS,
  OWNERSHIP_OPTIONS,
  SEARCH_BEDROOM_OPTIONS,
  allInclusivePatch,
  areaUnitPatch,
  brokerageText,
  dateShown,
  dateText,
  phoneText,
  decimal,
  floorText,
  isCalendarDate,
  pricingChoices,
  taxExcludedPatch,
  timeText,
  todayInIndia,
} from './post-inputs.ts';
import { asksCarSpaces } from './post-terms.ts';

const HOME: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', purpose: 'rent', category: 'residential', propertyType: 'apartment' };

test('text filters keep only what each field takes', () => {
  assert.equal(decimal('1,050.5 sq ft'), '1,050.5');
  assert.equal(floorText('g12a'), 'g12');
  assert.equal(floorText('12345'), '123');
  assert.equal(brokerageText('1.5%abc99'), '1.599');
  assert.equal(dateText('2027-01-15 and more'), '2027-01-15');
});

test('a date is read day first or year first, and shown day first', () => {
  for (const typed of ['15/01/2027', '15-1-2027', '15.01.2027', '15 01 2027', '2027/01/15', '2027-1-15']) {
    assert.equal(dateText(typed), '2027-01-15', typed);
  }
  assert.equal(dateShown('2027-01-15'), '15-01-2027');
  assert.equal(dateShown('15-01-20'), '15-01-20');
  // Not a real day: kept, so the step can say so.
  assert.equal(isCalendarDate(dateText('31/02/2027')), false);
});

test('a date or time can be typed key by key, and corrected', () => {
  const type = (keys: string) =>
    [...keys].reduce((value, key) => dateText(dateShown(value) + key, dateShown(value)), '');
  assert.equal(type('15/01/2027'), '2027-01-15');
  assert.equal(type('5-1-2027'), '2027-01-05');
  assert.equal(type('2027-01-15'), '2027-01-15');
  assert.equal(dateText('1-01-2027', '15-01-2027'), '1-01-2027');
  assert.equal(dateText('16-01-2027', '1-01-2027'), '2027-01-16');
  const time = (keys: string) => [...keys].reduce((value, key) => timeText(value + key, value), '');
  for (const [keys, read] of [['9:30', '09:30'], ['0930', '09:30'], ['18:30', '18:30'], ['1830', '18:30'], ['9.30', '09:30']]) {
    assert.equal(time(keys ?? ''), read);
  }
  assert.equal(timeText('9:30', '09:30'), '9:30');
});

test('picking bigha fills in the usual size only when none is typed and the state has one', () => {
  const inState = { ...HOME, state: 'Rajasthan' };
  const filled = areaUnitPatch(inState, 'bigha');
  assert.equal(filled.areaUnit, 'bigha');
  assert.equal(typeof filled.bighaSqft, 'string');
  assert.deepEqual(areaUnitPatch({ ...inState, bighaSqft: '27000' }, 'bigha'), { areaUnit: 'bigha' });
  assert.deepEqual(areaUnitPatch({ ...HOME, state: '' }, 'bigha'), { areaUnit: 'bigha' });
  assert.deepEqual(areaUnitPatch(inState, 'sqft'), { areaUnit: 'sqft' });
});

test('all-inclusive and taxes-extra clear each other, and unticking leaves the other alone', () => {
  assert.deepEqual(allInclusivePatch({ isTaxExcluded: true }, true), { isAllInclusive: true, isTaxExcluded: false });
  assert.deepEqual(allInclusivePatch({ isTaxExcluded: true }, false), { isAllInclusive: false, isTaxExcluded: true });
  assert.deepEqual(taxExcludedPatch({ isAllInclusive: true }, true), { isTaxExcluded: true, isAllInclusive: false });
});

test('pricing choices: car parking and no-brokerage are offered only where they mean something', () => {
  // Parking unanswered still offers car parking; a bike space alone does not.
  assert.ok(pricingChoices(HOME).priceIncludesOptions.some((option) => option.value === 'car_parking'));
  const owner = pricingChoices({ ...HOME, parking: 'two_wheeler' });
  assert.equal(owner.asksMaintenanceAmount, true);
  assert.ok(!owner.priceIncludesOptions.some((option) => option.value === 'car_parking'));
  assert.ok(!owner.rentOfferOptions.some((option) => option.value === 'zero_brokerage'));

  const agent = pricingChoices({ ...HOME, role: 'agent', parking: 'both', maintenanceIncluded: 'yes' });
  assert.equal(agent.asksMaintenanceAmount, false);
  assert.ok(agent.priceIncludesOptions.some((option) => option.value === 'car_parking'));
  assert.ok(agent.rentOfferOptions.some((option) => option.value === 'zero_brokerage'));
  assert.equal(pricingChoices({ ...HOME, category: 'plot' }).asksMaintenanceAmount, false);
});

test('deposit chips and ownership read as the form shows them', () => {
  assert.deepEqual(DEPOSIT_OPTIONS.map((option) => option.label), ['None', '1 month', '2 months', '6 months']);
  assert.deepEqual(OWNERSHIP_OPTIONS[2], { value: 'cooperative_society', label: 'Co-operative society' });
});

test("today in India rolls over at India's midnight, not the device's", () => {
  assert.equal(todayInIndia(new Date('2026-10-19T18:29:00Z')), '2026-10-19');
  assert.equal(todayInIndia(new Date('2026-10-19T18:30:00Z')), '2026-10-20');
});

test('a typed available-from date must be a real day', () => {
  assert.equal(isCalendarDate('2027-01-15'), true);
  assert.equal(isCalendarDate('2027-02-30'), false);
  assert.equal(isCalendarDate('15/01/2027'), false);
  const details = { ...HOME, bedrooms: '2', area: '1050' };
  assert.equal(stepErrors('details', { ...details, availableFrom: '2027-13-01' }).availableFrom !== undefined, true);
  assert.equal(stepErrors('details', { ...details, availableFrom: '' }).availableFrom, undefined);
  assert.equal(stepErrors('details', { ...details, availableFrom: '2027-01-15' }).availableFrom, undefined);
});

test('car spaces are asked only once a car space is chosen, unlike car parking in the price', () => {
  assert.equal(asksCarSpaces(HOME), false);
  assert.equal(asksCarSpaces({ ...HOME, parking: 'two_wheeler' }), false);
  assert.equal(asksCarSpaces({ ...HOME, parking: 'four_wheeler' }), true);
  assert.equal(asksCarSpaces({ ...HOME, parking: 'both' }), true);
});

test('a phone number keeps digits and spaces, up to twelve characters', () => {
  assert.equal(phoneText('+91 98450-12345 ext'), '91 984501234');
  assert.equal(phoneText('98450 12345'), '98450 12345');
});

test('search bedrooms are exactly the contract values 0 to 4, four meaning four or more', () => {
  assert.deepEqual(SEARCH_BEDROOM_OPTIONS.map((option) => option.value), ['0', '1', '2', '3', '4']);
  assert.equal(SEARCH_BEDROOM_OPTIONS[4].label, '4+ BHK');
});
