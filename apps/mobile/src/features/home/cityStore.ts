/**
 * Keeping the chosen city between launches. `useCity.ts` hands this the phone's
 * secure store (the one store the app already ships); the tests hand it a Map.
 */
import type { SecureBackend } from '../../lib/tokenStore.ts';
import type { ChosenCity } from './city.ts';

type Backend = Pick<SecureBackend, 'getItemAsync' | 'setItemAsync'>;

function parse(held: string | null): ChosenCity | null {
  try {
    const value: unknown = JSON.parse(held ?? 'null');
    if (typeof value !== 'object' || value === null || !('name' in value)) return null;
    const { name } = value;
    const state = 'state' in value && typeof value.state === 'string' ? value.state : null;
    return typeof name === 'string' && name.trim() !== '' ? { name, state } : null;
  } catch {
    // Not JSON: the same as nothing chosen.
    return null;
  }
}

export function createCityStore(backend: Backend, key: string) {
  let chosen: ChosenCity | null = null;
  return {
    async read(): Promise<ChosenCity | null> {
      // A phone that cannot read what it holds has, for now, no choice to show.
      const held = await backend.getItemAsync(key).catch(() => null);
      // Chosen while the read was out wins.
      return chosen ?? parse(held);
    },
    async save({ name, state }: ChosenCity): Promise<void> {
      chosen = { name, state };
      await backend.setItemAsync(key, JSON.stringify(chosen));
    },
  };
}
