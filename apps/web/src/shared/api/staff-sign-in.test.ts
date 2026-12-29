import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, setStaffSignInPrompt } from './api-origin';

/** A change refused until the person signs in again is sent once more after they have. */
const refused = () =>
  new Response(
    JSON.stringify({
      type: 'about:blank',
      title: 'Forbidden',
      status: 403,
      code: 'STAFF_SIGN_IN_AGAIN',
      detail: 'Enter a new sign-in code to do this.',
    }),
    { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
  );
const done = () =>
  new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });

const server = vi.fn<typeof fetch>();
const prompt = vi.fn<() => Promise<boolean>>();
const post = () => apiFetch('/v1/admin/payouts', { method: 'POST', body: '{"amountPaise":100}' });

let unregister: () => void;

beforeEach(() => {
  server.mockReset();
  prompt.mockReset().mockResolvedValue(true);
  vi.stubGlobal('fetch', server);
  unregister = setStaffSignInPrompt(prompt);
});
afterEach(() => {
  unregister();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('a change that needs a recent sign-in', () => {
  it('is sent once more, with the same method and body, after signing in', async () => {
    server.mockResolvedValueOnce(refused()).mockResolvedValueOnce(done());
    const response = await post();

    expect(response.status).toBe(200);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(server).toHaveBeenCalledTimes(2);
    for (const [path, init] of server.mock.calls) {
      expect(path).toBe('/v1/admin/payouts');
      expect(init).toMatchObject({ method: 'POST', body: '{"amountPaise":100}' });
    }
  });

  it('asks once for requests refused together', async () => {
    server
      .mockResolvedValueOnce(refused())
      .mockResolvedValueOnce(refused())
      .mockImplementation(async () => done());
    let answer: (signedIn: boolean) => void = () => undefined;
    prompt.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const both = Promise.all([post(), post()]);
    await vi.waitFor(() => expect(server).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve));
    answer(true);

    expect((await both).map((response) => response.status)).toEqual([200, 200]);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(server).toHaveBeenCalledTimes(4);
  });

  it('gets the refusal back, unread, when the person does not sign in', async () => {
    server.mockResolvedValueOnce(refused());
    prompt.mockResolvedValue(false);
    const response = await post();

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'STAFF_SIGN_IN_AGAIN' });
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('does not ask a second time for one request', async () => {
    server.mockImplementation(async () => refused());
    expect((await post()).status).toBe(403);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(server).toHaveBeenCalledTimes(2);
  });

  it('asks again for a later request', async () => {
    server
      .mockResolvedValueOnce(refused())
      .mockResolvedValueOnce(done())
      .mockResolvedValueOnce(refused())
      .mockResolvedValueOnce(done());
    await post();
    await post();
    expect(prompt).toHaveBeenCalledTimes(2);
  });

  it('leaves other refusals alone', async () => {
    server.mockResolvedValue(
      new Response('{"code":"FORBIDDEN"}', {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    expect((await post()).status).toBe(403);
    expect(prompt).not.toHaveBeenCalled();
  });

  it('never asks during a server render', async () => {
    vi.stubEnv('SSR', true);
    server.mockResolvedValue(refused());
    expect((await post()).status).toBe(403);
    expect(prompt).not.toHaveBeenCalled();
    expect(server).toHaveBeenCalledTimes(1);
  });
});
