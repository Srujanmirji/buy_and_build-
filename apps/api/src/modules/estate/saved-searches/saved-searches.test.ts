import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_SAVED_SEARCHES, SavedSearchesService } from './saved-searches.service.js';

const NOW = new Date('2026-11-03T10:00:00Z');

function build(options: {
  count?: number;
  due?: Array<{ id: string; apiQuery: Record<string, string> }>;
  totals?: Record<string, number | Error>;
  claimed?: boolean;
} = {}) {
  const calls = { add: [] as unknown[], searched: [] as unknown[], recorded: [] as unknown[], touched: [] as string[] };
  const repository = {
    async countForUser() {
      return options.count ?? 0;
    },
    async add(input: unknown) {
      calls.add.push(input);
      return { id: 's1', label: 'x', url: '/properties/search', createdAt: NOW };
    },
    async due() {
      return (options.due ?? []).map((row) => ({ ...row, userId: 'u1', label: '2 BHK in Dharwad', newSince: NOW }));
    },
    async touchChecked(id: string) {
      calls.touched.push(id);
    },
    async markNotified(_id: string, _before: Date, _now: Date, send: (tx: unknown) => Promise<void>) {
      if (options.claimed === false) return false;
      await send('tx');
      return true;
    },
  };
  const search = async (filters: Record<string, unknown>) => {
    calls.searched.push(filters);
    const id = String(filters.city);
    const total = options.totals?.[id] ?? 0;
    if (total instanceof Error) throw total;
    return { total };
  };
  const notifications = {
    async record(_tx: unknown, input: unknown) {
      calls.recorded.push(input);
      return 'n1';
    },
  };
  const logged: unknown[] = [];
  const logger = { error: (context: unknown) => void logged.push(context) };
  return {
    service: new SavedSearchesService(repository as never, search as never, notifications as never, logger),
    calls,
    logged,
  };
}

test('keeps only the search filters, and only a path under /properties/', async () => {
  const { service, calls } = build();

  await service.add('u1', {
    label: '  2 BHK in Dharwad ',
    url: '/properties/search?city=Dharwad&bhk=2',
    query: { city: 'Dharwad', bedrooms: '2', limit: '20', userId: 'someone-else', minPricePaise: 1000000 },
  });

  assert.deepEqual(calls.add, [
    {
      userId: 'u1',
      label: '2 BHK in Dharwad',
      url: '/properties/search?city=Dharwad&bhk=2',
      apiQuery: { city: 'Dharwad', bedrooms: '2', minPricePaise: '1000000' },
    },
  ]);
  await assert.rejects(
    () => service.add('u1', { label: 'x', url: 'https://evil.example/properties', query: {} }),
    /cannot be saved/,
  );
});

test(`stops at ${MAX_SAVED_SEARCHES} saved searches`, async () => {
  const { service } = build({ count: MAX_SAVED_SEARCHES });
  await assert.rejects(
    () => service.add('u1', { label: 'x', url: '/properties/search', query: {} }),
    /Remove one to save another/,
  );
});

test('alerts once when new homes match, and moves on when none do', async () => {
  const { service, calls } = build({
    due: [
      { id: 'a', apiQuery: { city: 'Dharwad' } },
      { id: 'b', apiQuery: { city: 'Hubballi' } },
    ],
    totals: { Dharwad: 3, Hubballi: 0 },
  });

  const result = await service.runAlerts(NOW);

  assert.deepEqual(result, { checked: 2, alerted: 1 });
  assert.equal(calls.recorded.length, 1);
  assert.match((calls.recorded[0] as { body: string }).body, /3 new homes match “2 BHK in Dharwad”/);
  assert.deepEqual(calls.touched, ['b']);
  // The search is the saved filters, limited to what is new.
  assert.deepEqual(
    Object.fromEntries(Object.entries(calls.searched[0] as object).filter(([, value]) => value !== undefined)),
    { city: 'Dharwad', publishedAfter: NOW, limit: 1, offset: 0 },
  );
});

test('a search another instance already alerted is not sent twice', async () => {
  const { service, calls } = build({ due: [{ id: 'a', apiQuery: { city: 'Dharwad' } }], totals: { Dharwad: 1 }, claimed: false });

  assert.deepEqual(await service.runAlerts(NOW), { checked: 1, alerted: 0 });
  assert.equal(calls.recorded.length, 0);
});

test('one failing search does not stop the rest, and is logged', async () => {
  const { service, logged } = build({
    due: [
      { id: 'a', apiQuery: { city: 'Broken' } },
      { id: 'b', apiQuery: { city: 'Dharwad' } },
    ],
    totals: { Broken: new Error('boom'), Dharwad: 2 },
  });

  assert.deepEqual(await service.runAlerts(NOW), { checked: 2, alerted: 1 });
  assert.equal(logged.length, 1);
  assert.equal((logged[0] as { savedSearchId: string }).savedSearchId, 'a');
});

test('a saved PG search keeps who it is for, meals and sharing', async () => {
  const { service, calls } = build();

  await service.add('u1', {
    label: 'PGs for women with meals',
    url: '/properties/search?tab=pg&pgfor=women&food=1&sharing=2',
    query: { city: 'Dharwad', propertyType: 'pg', pgFor: 'women', food: 'true', sharing: '2' },
  });

  assert.deepEqual((calls.add[0] as { apiQuery: unknown }).apiQuery, {
    city: 'Dharwad',
    propertyType: 'pg',
    pgFor: 'women',
    food: 'true',
    sharing: '2',
  });
});

test('every filter the search understands can be saved, so alerts mean what the page meant', async () => {
  const { parseSearchQuery } = await import('../listings/search-query.js');
  const filters = Object.keys(parseSearchQuery({})).filter((key) => !['limit', 'offset', 'sort'].includes(key));
  const { service, calls } = build();

  await service.add('u1', {
    label: 'everything',
    url: '/properties/search',
    query: Object.fromEntries(filters.map((key) => [key, VALID_SAMPLE[key] ?? 'missing sample'])),
  });

  assert.deepEqual(Object.keys((calls.add[0] as { apiQuery: object }).apiQuery).sort(), [...filters].sort());
});

/** One value the search accepts for each filter. */
const VALID_SAMPLE: Record<string, string> = {
  city: 'Dharwad', q: 'lake view', purpose: 'sale', propertyType: 'apartment', sort: 'recent',
  minPricePaise: '100', maxPricePaise: '200', bedrooms: '2', furnishing: 'unfurnished',
  minBathrooms: '2', facing: 'north', transactionType: 'new', ownership: 'freehold',
  amenities: 'lift', amenitiesMatch: 'all', minFloor: '0', maxFloor: '5', maxAgeYears: '10',
  reraApproved: 'true', possession: 'ready', parking: 'four_wheeler', listedBy: 'owner',
  verified: 'true', postedBy: 'owner_verified', tenant: 'family', pets: 'true', nonVeg: 'true',
  pgFor: 'women', food: 'true', sharing: '2', availableBy: '2027-01-01', minAreaSqft: '500',
  maxAreaSqft: '900', hasPhotos: 'true',
};

test('a filter the search would drop is not saved, so it cannot fail every alert run', async () => {
  const { service, calls } = build();

  await service.add('u1', {
    label: 'broken',
    url: '/properties/search',
    query: { city: 'Dharwad', minPricePaise: '1e21', maxPricePaise: '-5', minAreaSqft: '0.5', purpose: 'lease' },
  });

  assert.deepEqual((calls.add[0] as { apiQuery: unknown }).apiQuery, { city: 'Dharwad' });
});
