import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { action, loader } from './api-proxy';

const call = (fn: typeof loader, request: Request) =>
  fn({ request, params: {}, context: {} } as Parameters<typeof loader>[0]);

describe('api proxy', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    // vitest runs components in jsdom, where SSR is false; the proxy only ever runs on the server.
    vi.stubEnv('SSR', true);
    process.env.API_ORIGIN = 'http://api.internal:4000';
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('forwards path, query, cookies and the visitor address; drops host', async () => {
    fetchMock.mockResolvedValue(new Response('{"ok":true}', { status: 200 }));

    await call(
      loader,
      new Request('https://app.example/v1/listings?city=pune', {
        headers: {
          cookie: 'sid=1',
          'x-real-ip': '1.2.3.4',
          host: 'app.example',
          'accept-encoding': 'gzip, br',
        },
      }),
    );

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sent = new Headers(init.headers);
    expect(url).toBe('http://api.internal:4000/v1/listings?city=pune');
    expect(sent.get('cookie')).toBe('sid=1');
    expect(sent.get('x-real-ip')).toBe('1.2.3.4');
    expect(sent.has('host')).toBe(false);
    expect(sent.get('accept-encoding')).toBe('identity');
    expect(init.redirect).toBe('manual');
  });

  it('sends the body of a POST and returns status and every Set-Cookie', async () => {
    const upstream = new Headers({ 'content-type': 'application/json' });
    upstream.append('set-cookie', 'a=1; HttpOnly');
    upstream.append('set-cookie', 'b=2; HttpOnly');
    fetchMock.mockResolvedValue(new Response('{}', { status: 201, headers: upstream }));

    const response = await call(
      action,
      new Request('https://app.example/v1/leads/reveal', { method: 'POST', body: '{"id":1}' }),
    );

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).not.toBeUndefined();
    expect(response.status).toBe(201);
    expect(response.headers.getSetCookie()).toEqual(['a=1; HttpOnly', 'b=2; HttpOnly']);
  });

  it.each([
    ['a change', '/v1/listings', true],
    ['a staff search', '/v1/admin/users/search', false],
  ])('says to check first when %s gets no answer: %s', async (_name, path, isTold) => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const response = await action({
      request: new Request(`https://app.example${path}`, { method: 'POST', body: '{}' }),
      params: {},
      context: {},
    } as Parameters<typeof action>[0]);
    const problem = (await response.json()) as { detail?: string };

    expect(response.status).toBe(502);
    expect(Boolean(problem.detail)).toBe(isTold);
  });

  it('answers 502 when the API is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));

    const response = await call(loader, new Request('https://app.example/v1/health'));

    expect(response.status).toBe(502);
  });

  it.each([
    ['finishing a video upload', 'POST', '/v1/listings/abc/video/uploads/def/complete', 240_000],
    ['starting a video upload', 'POST', '/v1/listings/abc/video/uploads', 30_000],
    ['any other call', 'POST', '/v1/listings/abc/publish', 30_000],
  ])('gives %s its time limit', async (_name, method, path, milliseconds) => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(new Response('{}'));

    await call(action, new Request(`https://app.example${path}`, { method }));

    expect(timeout).toHaveBeenCalledWith(milliseconds);
    timeout.mockRestore();
  });
});
