import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoaderFunctionArgs } from 'react-router';

import { loader } from '../app/proxy/api-proxy';
import { requestIdOf } from '../shared/lib/server-log';

const callProxy = (request: Request) =>
  loader({ request, params: {}, context: {} } as LoaderFunctionArgs);

/** The JSON lines written to stderr while `run` runs. */
async function stderrLines(run: () => Promise<unknown>) {
  const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  await run();
  return write.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
}

describe('request ids on the web server', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sends the API an id it can log, and keeps one the caller already gave', async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    const sentId = () => new Headers(fetch.mock.lastCall![1]!.headers).get('x-request-id');

    await callProxy(new Request('http://localhost/v1/listings/search'));
    expect(sentId()).toMatch(/^[0-9a-f-]{36}$/);

    await callProxy(
      new Request('http://localhost/v1/listings/search', {
        headers: { 'x-request-id': 'edge-42' },
      }),
    );
    expect(sentId()).toBe('edge-42');
  });

  it('logs an unreachable API as one JSON line that carries the id the visitor got back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
    );
    let response: Response | undefined;

    const lines = await stderrLines(async () => {
      response = await callProxy(new Request('http://localhost/v1/orders/mine'));
    });

    expect(response!.status).toBe(502);
    expect(lines).toEqual([
      expect.objectContaining({
        level: 50,
        msg: 'API proxy failed',
        requestId: response!.headers.get('x-request-id'),
        method: 'GET',
        path: '/v1/orders/mine',
        statusCode: 502,
        err: expect.objectContaining({ message: 'fetch failed' }),
      }),
    ]);
  });

  it('gives one request one id, and replaces an id too long to trust', () => {
    const request = new Request('http://localhost/', {
      headers: { 'x-request-id': 'x'.repeat(129) },
    });

    const id = requestIdOf(request);

    expect(id).not.toBe('x'.repeat(129));
    expect(requestIdOf(request)).toBe(id);
  });
});
