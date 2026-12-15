import { vi } from 'vitest';
import type { Premium } from '@buybuild/contracts/types';

/**
 * Answers the one question the app shell asks the server on every page.
 *
 * Without this the store's fetch never settles under jsdom, `usePremium()`
 * stays null, and every premium-shaped thing correctly renders nothing — which
 * looks exactly like a component that has broken.
 */
export function stubPremium(premium: Partial<Premium> = {}, routes: Record<string, unknown> = {}): void {
  const body: Premium = {
    isEnabled: true,
    pricePaise: 49_900,
    freeTrialMonths: 0,
    freeMonthlyReveals: 5,
    priceNotice: null,
    ...premium,
  };

  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input instanceof Request ? input.url : input);

    if (url.includes('/v1/premium')) {
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    }

    for (const [path, payload] of Object.entries(routes)) {
      if (url.includes(path)) {
        return Promise.resolve(new Response(JSON.stringify(payload), { status: 200 }));
      }
    }

    return Promise.reject(new Error(`Unstubbed request in test: ${url}`));
  });
}

/** Every host a render touched, for asserting nothing third-party was called. */
export function requestedHosts(spy: { mock: { calls: unknown[][] } }): string[] {
  return spy.mock.calls.map((call) => {
    const [input] = call;
    const url = String(input instanceof Request ? input.url : input);
    return url.startsWith('http') ? new URL(url).host : 'same-origin';
  });
}
