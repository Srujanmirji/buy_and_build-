// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { loaded } from './problem';
import { searchListings } from './listings-search.api';
import { searchProjects } from './projects.api';
import { apiFetch, checkApiOrigin, visitorHeaders } from './api-origin';

/** An API that never answers: it gives up only when its signal does, as `fetch` would. */
const silentApi = vi.fn(
  (_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) reject(signal.reason);
      signal?.addEventListener('abort', () => reject(signal.reason));
    }),
);

let limit: AbortController;
let stderr: MockInstance<typeof process.stderr.write>;

const logged = () => stderr.mock.calls.map(([line]) => String(line)).join('');
const passTimeLimit = () => limit.abort(new DOMException('too slow', 'TimeoutError'));

beforeEach(() => {
  vi.stubEnv('SSR', true);
  vi.stubEnv('API_ORIGIN', 'http://api.railway.internal:4000');
  vi.stubGlobal('fetch', silentApi);
  limit = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
  stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
});

afterEach(() => {
  silentApi.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('apiFetch on the server', () => {
  it('gives up after 8 seconds with a 503, and says so in the log', async () => {
    const pending = apiFetch('/v1/listings/search');
    passTimeLimit();
    const response = await pending;

    expect(AbortSignal.timeout).toHaveBeenCalledWith(8_000);
    expect(response.status).toBe(503);
    expect(silentApi.mock.calls[0][0]).toBe('http://api.railway.internal:4000/v1/listings/search');
    expect(logged()).toContain('/v1/listings/search');
  });

  it.each([
    ['a listing search', (headers: HeadersInit) => searchListings({}, headers)],
    ['a project search', (headers: HeadersInit) => searchProjects({}, headers)],
  ])('shows the 503 error page when %s is too slow', async (_name, read) => {
    const pending = loaded<unknown>(read(visitorHeaders(new Request('https://site.example/'))));
    passTimeLimit();

    await expect(pending).rejects.toMatchObject({ init: { status: 503 } });
  });

  it('stops when the visitor leaves the page it was rendering', async () => {
    const visitor = new AbortController();
    const request = new Request('https://site.example/', { signal: visitor.signal });
    const pending = searchListings({}, visitorHeaders(request));
    visitor.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(logged()).toBe('');
  });

  it('stops on a signal the caller passes itself', async () => {
    const caller = new AbortController();
    const pending = apiFetch('/v1/premium', { signal: caller.signal });
    caller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('apiFetch in the browser', () => {
  it('asks this origin, with no time limit of its own', async () => {
    vi.stubEnv('SSR', false);
    const browserFetch = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', browserFetch);

    await apiFetch('/v1/premium', { credentials: 'include' });

    expect(browserFetch).toHaveBeenCalledWith('/v1/premium', { credentials: 'include' });
    expect(AbortSignal.timeout).not.toHaveBeenCalled();
  });
});

describe('checkApiOrigin', () => {
  it.each([
    'http://buyandbuild.railway.internal:4000',
    'http://localhost:4000',
    'http://127.0.0.1:4000',
  ])('says nothing about %s', (origin) => {
    vi.stubEnv('API_ORIGIN', origin);
    checkApiOrigin();
    expect(logged()).toBe('');
  });

  it.each([
    '',
    'https://api.up.railway.app',
    'https://railway.internal.example.com',
    'buyandbuild.railway.internal:4000',
  ])('logs one error for %j and carries on', (origin) => {
    vi.stubEnv('API_ORIGIN', origin);
    checkApiOrigin();

    expect(stderr).toHaveBeenCalledTimes(1);
    expect(JSON.parse(logged())).toMatchObject({
      level: 50,
      msg: expect.stringContaining('API_ORIGIN'),
    });
  });
});
