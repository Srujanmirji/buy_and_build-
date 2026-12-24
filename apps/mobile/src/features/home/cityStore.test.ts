import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCityStore } from './cityStore.ts';

function phone(initial?: string) {
  const held = new Map<string, string>();
  if (initial !== undefined) held.set('city', initial);
  return {
    held,
    getItemAsync: async (key: string) => held.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void held.set(key, value),
  };
}

const PUNE = { name: 'Pune', state: 'Maharashtra' };

test('the chosen city is still there after the app restarts', async () => {
  const backend = phone();
  await createCityStore(backend, 'city').save({ ...PUNE });
  assert.deepEqual(await createCityStore(backend, 'city').read(), PUNE);
});

test('only the name and state are kept', async () => {
  const backend = phone();
  await createCityStore(backend, 'city').save({ ...PUNE, slug: 'pune', total: 4 } as typeof PUNE);
  assert.equal(backend.held.get('city'), JSON.stringify(PUNE));
});

test('nothing chosen, or something unreadable, is no city', async () => {
  for (const held of [undefined, '', 'pune', 'null', '{"state":"Goa"}', '{"name":"  "}', '{"name":7}']) {
    assert.equal(await createCityStore(phone(held), 'city').read(), null, String(held));
  }
  const broken = {
    ...phone(),
    getItemAsync: async (): Promise<string | null> => {
      throw new Error('locked');
    },
  };
  assert.equal(await createCityStore(broken, 'city').read(), null);
});

test('a choice made while the phone is still being read is not overwritten', async () => {
  const backend = phone(JSON.stringify(PUNE));
  const store = createCityStore(backend, 'city');
  const reading = store.read();
  await store.save({ name: 'Goa', state: null });
  assert.deepEqual(await reading, { name: 'Goa', state: null });
});
