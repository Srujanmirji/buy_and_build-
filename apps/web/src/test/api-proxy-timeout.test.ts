import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoaderFunctionArgs } from 'react-router';

import { action, loader } from '../app/proxy/api-proxy';
import { UNANSWERED_MESSAGE } from '../shared/api/api-origin';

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

  it.each([
    ['image/jpeg', null],
    ['application/pdf', null],
    ['application/octet-stream', null],
    ['video/mp4', null],
    ['application/json', 504],
  ])('sending %s has the answer %s after 30 seconds', async (contentType, expected) => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(fakeableTimeout);
    vi.stubGlobal('fetch', hangingFetch());
    const request = new Request('http://localhost/v1/listings/x/photos', {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: '{}',
    });

    let status: number | null = null;
    const args = { request, params: {}, context: {} } as LoaderFunctionArgs;
    const answer = action(args).then((response) => {
      status = response.status;
    });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(status).toBe(expected);

    // A hung API still ends an upload, before Node's own five minutes do.
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    await answer;
    expect(status).toBe(504);
  });

  it.each([
    ['POST', UNANSWERED_MESSAGE],
    ['GET', undefined],
  ])('says that a %s with no answer may have gone through: %s', async (method, detail) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const request = new Request('http://localhost/v1/orders', { method });

    const response = await action({ request, params: {}, context: {} } as LoaderFunctionArgs);

    expect(response.status).toBe(502);
    expect(((await response.json()) as { detail?: string }).detail).toBe(detail);
  });
});
