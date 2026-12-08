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

describe('the /v1 proxy', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('answers 504 when the API does not, instead of holding the request open', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const request = new Request('http://localhost/v1/listings/search');

    const answer = loader({ request, params: {}, context: {} } as LoaderFunctionArgs);
    await vi.advanceTimersByTimeAsync(30_000);
    const response = await answer;

    expect(response.status).toBe(504);
  });
});
