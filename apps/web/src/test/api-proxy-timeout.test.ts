import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoaderFunctionArgs } from 'react-router';

import { loader } from '../app/proxy/api-proxy';

/** A fetch that never answers, the way a hung API looks from here. */
function hangingFetch() {
  return vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      }),
  );
}

/**
 * AbortSignal.timeout runs on a timer of its own, which Vitest's fake timers
 * do not advance (since Vitest 4). This one is driven by setTimeout, so they do.
 */
function fakeableTimeout(ms: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(
    () => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')),
    ms,
  );
  return controller.signal;
}

describe('the /v1 proxy', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('answers 504 when the API does not, instead of holding the request open', async () => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(fakeableTimeout);
    vi.stubGlobal('fetch', hangingFetch());
    const request = new Request('http://localhost/v1/listings/search');

    const answer = loader({ request, params: {}, context: {} } as LoaderFunctionArgs);
    await vi.advanceTimersByTimeAsync(30_000);
    const response = await answer;

    expect(response.status).toBe(504);
  });
});
