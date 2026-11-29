import type { PublicProvider } from '@buybuild/contracts/types';

/**
 * How a provider's number may reach the page.
 *
 * Locked has no phone field on purpose: a number that is not in the props
 * cannot leak through them, however the card is styled. Public is a provider
 * who subscribed to show their number, which anyone may then see.
 *
 * ponytail: the API has no provider subscription yet, so every live provider
 * is locked. When it does, this belongs in packages/contracts/openapi.yaml and
 * the search response, not here.
 */
export type ProviderContact = { state: 'locked' } | { state: 'public'; phone: string };

export const LOCKED_CONTACT: ProviderContact = { state: 'locked' };

export interface ProviderEntry {
  provider: PublicProvider;
  contact: ProviderContact;
}

/**
 * Whether example data may appear: the local dev server only. Not a production
 * build, and not the test run, whose assertions are about real data.
 *
 * The services directory has its own switch on top of this one, which a demo
 * build can turn on — see showDirectoryExamples in features/services.
 */
export const showExampleProviders = import.meta.env.DEV && import.meta.env.MODE !== 'test';
