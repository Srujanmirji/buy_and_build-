import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  compareNoun,
  compareGroups,
  compareTitle,
  inShort,
  otherPicks,
  seeLabel,
  parsePicks,
  togglePick,
  withPick,
} from './compareModel.ts';
import { createPicksStore } from './picksStore.ts';

const home = (listingCode: string, more: Partial<PublicListing> = {}) =>
  ({ listingCode, purpose: 'sale', propertyType: 'apartment', ...more }) as PublicListing;

test('at most three picks: a fourth is left out, a picked one comes off', () => {
  assert.deepEqual(togglePick(['A'], 'B'), ['A', 'B']);
  assert.deepEqual(togglePick(['A', 'B'], 'A'), ['B']);
  assert.deepEqual(togglePick(['A', 'B', 'C'], 'D'), ['A', 'B', 'C']);
  assert.deepEqual(withPick(['A'], 'A'), ['A']);
  assert.deepEqual(withPick(['A', 'B', 'C'], 'D'), ['A', 'B', 'C']);
});

test('what the phone holds is checked before it is used', () => {
  assert.deepEqual(parsePicks('["BNB-1","BNB-2"]'), ['BNB-1', 'BNB-2']);
  assert.deepEqual(parsePicks('["A","A",5,"../x","B","C","D"]'), ['A', 'B', 'C']);
  for (const bad of [null, '', 'oops', '{"a":1}']) assert.deepEqual(parsePicks(bad), []);
});

test('the picks are kept between launches, and a phone that cannot read has none', async () => {
  const held = new Map<string, string>();
  const backend = {
    getItemAsync: async (key: string) => held.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void held.set(key, value),
    deleteItemAsync: async (key: string) => void held.delete(key),
  };
  await createPicksStore(backend, 'picks').save(['A', 'B']);
  assert.deepEqual(await createPicksStore(backend, 'picks').read(), ['A', 'B']);
  const broken = { ...backend, getItemAsync: async () => Promise.reject(new Error('locked')) };
  assert.deepEqual(await createPicksStore(broken, 'picks').read(), []);
});

test('shops and plots are not called homes', () => {
  assert.equal(compareTitle([home('A'), home('B', { purpose: 'rent' })]), 'Compare homes');
  assert.equal(compareTitle([home('A'), home('B', { propertyType: 'plot' })]), 'Compare listings');
});

test('clearing the picks leaves nothing, even where the phone will not delete', async () => {
  for (const canDelete of [true, false]) {
    const held = new Map([['picks', '["A"]']]);
    const store = createPicksStore(
      {
        getItemAsync: async (key: string) => held.get(key) ?? null,
        setItemAsync: async (key: string, value: string) => void held.set(key, value),
        deleteItemAsync: async (key: string) => {
          if (!canDelete) throw new Error('locked');
          held.delete(key);
        },
      },
      'picks',
    );
    await store.clear();
    assert.deepEqual(await store.read(), []);
  }
});

test('shops and plots are listings in every line, not homes', () => {
  assert.equal(compareNoun('Compare homes'), 'home');
  assert.equal(compareNoun('Compare listings'), 'listing');
});

test('a See button that would break its words says See', () => {
  assert.equal(seeLabel('home', 3, 412, 1), 'See home');
  assert.equal(seeLabel('home', 3, 360, 1), 'See home');
  assert.equal(seeLabel('home', 3, 320, 1), 'See');
  assert.equal(seeLabel('listing', 3, 360, 1), 'See');
  assert.equal(seeLabel('listing', 2, 320, 1), 'See listing');
  assert.equal(seeLabel('home', 3, 412, 1.3), 'See');
});

test('a home unpicked in the sheet stays there to be picked again', () => {
  assert.deepEqual(otherPicks(['A', 'B'], ['B'], []), ['A', 'B']);
  assert.deepEqual(otherPicks(['A'], ['A', 'C'], ['C']), ['A']);
});

const rowsOf = (listings: PublicListing[]) => compareGroups(listings).flatMap(({ rows }) => rows);
const rowOf = (listings: PublicListing[], label: string) =>
  rowsOf(listings).find((row) => row.label === label);

test('rows come in groups, with the better number picked out', () => {
  const villa = home('A', {
    propertyType: 'villa',
    salePricePaise: 1_850_000_000,
    builtUpAreaSqft: 2850,
    bedrooms: 4,
    bathrooms: 4,
    listedBy: 'owner',
  });
  const flat = home('B', {
    salePricePaise: 1_240_000_000,
    builtUpAreaSqft: 1640,
    bedrooms: 3,
    bathrooms: 4,
    listedBy: 'agent',
  });
  assert.deepEqual(
    compareGroups([villa, flat]).map(({ title }) => title),
    ['Money', 'Space', 'Moving in'],
  );
  assert.equal(rowOf([villa, flat], 'Price')?.best, 1);
  assert.deepEqual(rowOf([villa, flat], 'For each sq ft'), {
    label: 'For each sq ft',
    values: ['₹6,491', '₹7,561'],
    best: 0,
  });
  assert.deepEqual(rowOf([villa, flat], 'Size'), {
    label: 'Size',
    values: ['2,850 sq ft', '1,640 sq ft'],
    best: 0,
  });
  // A tie, and a row with no better or worse, pick out neither.
  assert.equal(rowOf([villa, flat], 'Bathrooms')?.best, null);
  assert.deepEqual(rowOf([villa, flat], 'Listed by'), {
    label: 'Listed by',
    values: ['Owner', 'Agent'],
    best: null,
  });
  assert.equal(rowOf([villa, flat], 'The most a bank may lend')?.best, null);
});

test('a row shows only when some home states it, and says so where one does not', () => {
  const rows = rowsOf([
    home('A', { facing: 'east', possessionStatus: 'ready' }),
    home('B', { bedrooms: 0 }),
  ]);
  assert.deepEqual(rows, [
    { label: 'Bedrooms', values: ['Not stated', '1 RK'], best: null },
    { label: 'Possession', values: ['Ready to move', 'Not stated'], best: null },
    { label: 'Facing', values: ['East', 'Not stated'], best: null },
  ]);
});

test('what cannot apply is not called unstated, on a mix of sale, rent and land', () => {
  const sale = home('A', {
    salePricePaise: 100_000_000,
    builtUpAreaSqft: 1000,
    bedrooms: 2,
    possessionStatus: 'ready',
  });
  const rent = home('B', {
    purpose: 'rent',
    monthlyRentPaise: 2_000_000,
    builtUpAreaSqft: 900,
    securityDepositPaise: 5_000_000,
    bedrooms: 2,
  });
  const values = (label: string, listings = [sale, rent]) => rowOf(listings, label)?.values;
  assert.deepEqual(values('For each sq ft'), ['₹1,000', 'Does not apply']);
  assert.deepEqual(values('Possession'), ['Ready to move', 'Does not apply']);
  assert.deepEqual(values('Deposit'), ['Does not apply', '₹50,000']);
  assert.deepEqual(values('Rent, each month'), ['Does not apply', '₹20,000']);
  assert.deepEqual(values('Bedrooms', [sale, home('P', { propertyType: 'plot' })]), [
    '2',
    'Does not apply',
  ]);
});

test('two homes for sale in short, and nothing where they cannot be set side by side', () => {
  const villa = home('A', {
    propertyType: 'villa',
    bedrooms: 4,
    salePricePaise: 1_850_000_000,
    builtUpAreaSqft: 2850,
  });
  const flat = home('B', { bedrooms: 3, salePricePaise: 1_240_000_000, builtUpAreaSqft: 1640 });
  assert.equal(
    inShort([villa, flat]),
    'The 4 BHK villa gives 1,210 sq ft more. The 3 BHK flat costs ₹61 L less.',
  );
  assert.match(
    inShort([flat, { ...flat, salePricePaise: 1_000_000_000 }]) ?? '',
    /^The second costs/,
  );
  assert.equal(inShort([villa]), null);
  assert.equal(inShort([villa, { ...flat, purpose: 'rent' }]), null);
});
