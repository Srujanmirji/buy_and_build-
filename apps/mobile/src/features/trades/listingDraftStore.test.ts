import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createListingDraftStore } from './listingDraftStore.ts';

const DRAFT = {
  businessName: 'Sharma Plumbing',
  category: 'plumbing' as const,
  about: '',
  locality: 'Vidyanagar',
  city: 'Hubballi',
  pincode: '580020',
  experienceYears: '',
  projectsCompleted: '',
};

function memory() {
  const held = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => held.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void held.set(key, value),
    deleteItemAsync: async (key: string) => void held.delete(key),
  };
}

test('a saved listing draft comes back to the same account only', async () => {
  const store = createListingDraftStore(memory(), 'draft');
  await store.save('one', DRAFT);
  assert.deepEqual(await store.read('one'), DRAFT);
  assert.equal(await store.read('two'), null);
});

test('a clear is not undone by a save that was still on its way', async () => {
  const store = createListingDraftStore(memory(), 'draft');
  void store.save('one', DRAFT);
  await store.clear();
  assert.equal(await store.read('one'), null);
});

test('something that is not a whole draft counts as none', async () => {
  const backend = memory();
  await backend.setItemAsync(
    'draft',
    JSON.stringify({ userId: 'one', draft: { city: 'Hubballi' } }),
  );
  assert.equal(await createListingDraftStore(backend, 'draft').read('one'), null);
});
