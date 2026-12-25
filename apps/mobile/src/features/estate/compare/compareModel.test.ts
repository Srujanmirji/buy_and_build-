import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  compareNoun,
  compareRows,
  compareTitle,
  isPlateInBar,
  otherPicks,
  seeLabel,
  parsePicks,
  priceBars,
  sizeBlocks,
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

test('price per sq ft bars, the lowest picked out', () => {
  const bars = priceBars([
    home('A', { salePricePaise: 1_850_000_000, builtUpAreaSqft: 2850 }),
    home('B', { salePricePaise: 1_240_000_000, builtUpAreaSqft: 1640 }),
    home('C', { salePricePaise: 960_000_000, builtUpAreaSqft: 1800 }),
  ]);
  assert.deepEqual(
    bars.map((bar) => [bar.amount, bar.isLowest]),
    [
      ['₹6,491', false],
      ['₹7,561', false],
      ['₹5,333', true],
    ],
  );
  assert.equal(bars[1]?.share, 1);
});

test('no bars for rents, and nothing is lowest alone or in a tie', () => {
  assert.deepEqual(
    priceBars([home('A', { purpose: 'rent', monthlyRentPaise: 100, builtUpAreaSqft: 900 })]),
    [],
  );
  const sold = { salePricePaise: 100_000_000, builtUpAreaSqft: 1000 };
  const tied = priceBars([home('A', sold), home('B', sold), home('C')]);
  assert.deepEqual(
    tied.map((bar) => bar.isLowest),
    [false, false, false],
  );
  assert.equal(tied[2]?.amount, null);
});

test('sizes, the largest picked out; a plot by its land', () => {
  const blocks = sizeBlocks([
    home('A', { builtUpAreaSqft: 2850 }),
    home('B', { propertyType: 'plot', plotAreaSqft: 1200 }),
    home('C'),
  ]);
  assert.deepEqual(
    blocks.map((block) => [block.amount, block.isLargest]),
    [
      ['2,850', true],
      ['1,200', false],
      [null, false],
    ],
  );
});

test('a row shows only when some home states it, and says so where one does not', () => {
  const rows = compareRows([
    home('A', {
      bedrooms: 4,
      facing: 'east',
      parking: 'both',
      furnishing: 'semi_furnished',
      possessionStatus: 'ready',
      listedBy: 'owner',
    }),
    home('B', { bedrooms: 0, listedBy: 'builder' }),
  ]);
  assert.deepEqual(rows, [
    { label: 'Bedrooms', values: ['4', '1 RK'] },
    { label: 'Facing', values: ['East', 'Not stated'] },
    { label: 'Parking', values: ['Car and two-wheeler', 'Not stated'] },
    { label: 'Furnishing', values: ['Semi-furnished', 'Not stated'] },
    { label: 'Possession', values: ['Ready to move', 'Not stated'] },
    { label: 'Listed by', values: ['Owner', 'Builder'] },
  ]);
  const rented = compareRows([home('A', { purpose: 'rent', securityDepositPaise: 5_000_000 })]);
  assert.deepEqual(rented, [{ label: 'Deposit', values: ['₹50,000'] }]);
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

test('what cannot apply is not called unstated, on a mix of sale, rent and land', () => {
  const sale = home('A', { salePricePaise: 100_000_000, builtUpAreaSqft: 1000, bedrooms: 2 });
  const rent = home('B', {
    purpose: 'rent',
    monthlyRentPaise: 100,
    builtUpAreaSqft: 900,
    securityDepositPaise: 5_000_000,
    bedrooms: 2,
  });
  assert.deepEqual(
    priceBars([sale, rent]).map((bar) => [bar.amount, bar.missing]),
    [
      ['₹1,000', 'Not stated'],
      [null, 'Does not apply'],
    ],
  );
  const ready = compareRows([{ ...sale, possessionStatus: 'ready' }, rent]);
  assert.deepEqual(ready.find((row) => row.label === 'Possession')?.values, [
    'Ready to move',
    'Does not apply',
  ]);
  assert.deepEqual(ready.find((row) => row.label === 'Deposit')?.values, [
    'Does not apply',
    '₹50,000',
  ]);
  const land = compareRows([
    sale,
    home('P', { propertyType: 'plot' }),
    home('O', { propertyType: 'commercial_office' }),
  ]);
  assert.deepEqual(land.find((row) => row.label === 'Bedrooms')?.values, [
    '2',
    'Does not apply',
    'Does not apply',
  ]);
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

test('the Lowest plate goes inside a bar only where it does not make the bar taller', () => {
  assert.equal(isPlateInBar(130, 1), true);
  assert.equal(isPlateInBar(16, 1), false);
  assert.equal(isPlateInBar(40, 1.5), false);
});

test('a home unpicked in the sheet stays there to be picked again', () => {
  assert.deepEqual(otherPicks(['A', 'B'], ['B'], []), ['A', 'B']);
  assert.deepEqual(otherPicks(['A'], ['A', 'C'], ['C']), ['A']);
});
