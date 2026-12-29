// @vitest-environment node
import { createServer, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { loaded } from './problem';
import { searchListings } from './listings-search.api';
import { searchProjects } from './projects.api';
import { requestIdOf } from '../lib/server-log';
import {
  apiFetch,
  checkApiOrigin,
  OFFLINE_MESSAGE,
  SLOW_MESSAGE,
  UNANSWERED_MESSAGE,
  visitorHeaders,
} from './api-origin';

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

describe('the request id of a page', () => {
  it('is set as the request arrives, and sent with the API calls made to render it', async () => {
    checkApiOrigin();
    const sent: (string | undefined)[] = [];
    const server = createServer((incoming, outgoing) => {
      // What React Router does: a Request from the incoming headers, then a copy for the loader.
      const page = new Request('https://site.example/', {
        headers: incoming.headers as Record<string, string>,
      });
      sent.push(visitorHeaders(new Request(page.url, { headers: page.headers }))['x-request-id']);
      sent.push(requestIdOf(page));
      outgoing.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    await new Promise((resolve) =>
      get({ host: '127.0.0.1', port }, (r) => r.resume().on('end', resolve)),
    );
    await new Promise((resolve) => server.close(resolve));

    expect(sent[0]).toEqual(expect.any(String));
    expect(sent[0]).toBe(sent[1]);
  });
});

describe('apiFetch in the browser', () => {
  const browserFetch = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('SSR', false);
    browserFetch.mockReset().mockImplementation(silentApi as unknown as typeof fetch);
    vi.stubGlobal('fetch', browserFetch);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** The failure, once it comes; `undefined` while the call is still waiting. */
  function watch(pending: Promise<unknown>) {
    const seen: { error?: unknown } = {};
    pending.catch((error: unknown) => {
      seen.error = error;
    });
    return seen;
  }

  /** Headers straight away, then a body that only ends when the call is aborted. */
  const stalledBody = (contentType: string) => async (_url: unknown, init?: RequestInit) =>
    new Response(
      new ReadableStream({
        start(body) {
          init?.signal?.addEventListener('abort', () => body.error(init.signal?.reason));
        },
      }),
      { headers: { 'Content-Type': contentType } },
    );

  it('asks this origin and hands back the answer, leaving no timer behind', async () => {
    browserFetch.mockResolvedValue(Response.json({ ok: 1 }, { status: 201 }));

    const response = await apiFetch('/v1/premium', { credentials: 'include' });

    expect(browserFetch).toHaveBeenCalledWith(
      '/v1/premium',
      expect.objectContaining({ credentials: 'include', signal: expect.any(AbortSignal) }),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get('content-type')).toBe('application/json');
    await expect(response.json()).resolves.toEqual({ ok: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['GET', SLOW_MESSAGE],
    ['HEAD', SLOW_MESSAGE],
    ['POST', UNANSWERED_MESSAGE],
    ['DELETE', UNANSWERED_MESSAGE],
  ])('gives up on a %s after 35 seconds', async (method, message) => {
    const seen = watch(apiFetch('/v1/premium', { method }));

    await vi.advanceTimersByTimeAsync(34_999);
    expect(seen.error).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toBeInstanceOf(TypeError);
    expect(seen.error).toMatchObject({ message, cause: expect.anything() });
  });

  it.each([
    ['a file', '/v1/listings/1/photos', new Blob(['x'])],
    ['bytes', '/v1/listings/1/photos', new ArrayBuffer(1)],
    ['finishing a video', '/v1/listings/1/video/uploads/2/complete?x=1', undefined],
  ])('allows four and a half minutes for %s', async (_name, path, body) => {
    const seen = watch(apiFetch(path, { method: 'POST', body }));

    await vi.advanceTimersByTimeAsync(269_999);
    expect(seen.error).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toMatchObject({ message: UNANSWERED_MESSAGE });
  });

  it('says the visitor is offline when the server is never reached', async () => {
    const cause = new TypeError('Failed to fetch');
    browserFetch.mockRejectedValue(cause);

    const error: unknown = await apiFetch('/v1/premium').catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(TypeError);
    expect(error).toMatchObject({ message: OFFLINE_MESSAGE, cause });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('says a change may have gone through when the connection drops after it was sent', async () => {
    browserFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiFetch('/v1/support', { method: 'POST' })).rejects.toThrow(UNANSWERED_MESSAGE);
  });

  it('says to try again when a POST that only reads gets no answer', async () => {
    browserFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    const search = apiFetch('/v1/admin/users/search', { method: 'POST', isRead: true });

    await expect(search).rejects.toThrow(OFFLINE_MESSAGE);
  });

  it('says a change was not sent when there was no connection to begin with', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    browserFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiFetch('/v1/support', { method: 'POST' })).rejects.toThrow(OFFLINE_MESSAGE);
  });

  it.each(['before', 'after'])(
    'lets the caller abort %s the call starts, unchanged',
    async (when) => {
      const caller = new AbortController();
      if (when === 'before') caller.abort();
      const seen = watch(apiFetch('/v1/premium', { signal: caller.signal }));
      caller.abort();
      await vi.advanceTimersByTimeAsync(0);

      expect(seen.error).toBe(caller.signal.reason);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('ends a JSON answer whose body stalls', async () => {
    browserFetch.mockImplementation(stalledBody('application/problem+json; charset=utf-8'));
    const seen = watch(apiFetch('/v1/premium'));

    await vi.advanceTimersByTimeAsync(35_000);

    expect(seen.error).toMatchObject({ message: SLOW_MESSAGE });
  });

  it('does not cut a download short, and the caller can still stop it', async () => {
    browserFetch.mockImplementation(stalledBody('text/csv'));
    const caller = new AbortController();

    const response = await apiFetch('/v1/admin/revenue-sheets.csv', { signal: caller.signal });
    const seen = watch(response.text());
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(seen.error).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    caller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.error).toBe(caller.signal.reason);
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
