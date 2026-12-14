import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSession,
  DEV_DEMO_USER_ID,
  getSession,
  setSession,
  verifyStoredSession,
} from '../stores/session.store';

/**
 * The browser's session copy and the server's HttpOnly cookie can disagree —
 * after an expiry, after signing out in another tab, or when a stale test
 * session is left behind. The app then renders a signed-in header over a page
 * of "Sign in to continue", which is worse than either state on its own.
 */
describe('Session verification', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('drops a session the server does not recognise', async () => {
    setSession({ id: 'ghost', name: 'Ops Admin' } as never, 'admin');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await verifyStoredSession();

    expect(getSession()).toBeNull();
  });

  it('keeps a session the server accepts', async () => {
    setSession({ id: 'real', name: 'Srujan' } as never, 'buyer');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));

    await verifyStoredSession();

    expect(getSession()?.user.id).toBe('real');
  });

  it('takes the role the server now has, so a newly made verifier needs no sign-out', async () => {
    setSession({ id: 'real', name: 'Srujan' } as never, 'buyer');
    const changed = vi.fn();
    window.addEventListener('buybuild:session-changed', changed);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ id: 'real', role: 'verifier' })),
    );

    await verifyStoredSession();

    window.removeEventListener('buybuild:session-changed', changed);
    expect(getSession()?.role).toBe('verifier');
    expect(changed).toHaveBeenCalled();
  });

  it.each([
    ['a role this build does not know', { id: 'real', role: 'superuser' }],
    ['another account', { id: 'someone-else', role: 'admin' }],
  ])('keeps the stored role when the server names %s', async (_, body) => {
    setSession({ id: 'real', name: 'Srujan' } as never, 'buyer');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body)));

    await verifyStoredSession();

    expect(getSession()?.role).toBe('buyer');
  });

  it.each([
    ['signed out', () => clearSession(), null],
    ['signed in as someone else', () => setSession({ id: 'next' } as never, 'buyer'), 'next'],
  ])('ignores a late answer after the user %s', async (_, meanwhile, expected) => {
    for (const response of [
      Response.json({ id: 'real', role: 'verifier' }),
      new Response(null, { status: 401 }),
    ]) {
      setSession({ id: 'real', name: 'Srujan' } as never, 'buyer');
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          meanwhile();
          return response;
        }),
      );

      await verifyStoredSession();

      expect(getSession()?.user.id ?? null).toBe(expected);
      expect(getSession()?.role ?? 'buyer').toBe('buyer');
    }
  });

  it('keeps the session when the server cannot be reached', async () => {
    // Offline is not evidence that the session ended. Signing someone out
    // because their train went into a tunnel would be its own bug.
    setSession({ id: 'real', name: 'Srujan' } as never, 'buyer');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await verifyStoredSession();

    expect(getSession()?.user.id).toBe('real');
  });

  it('keeps the /dev-login demo user on the dev server, which the API never knows', async () => {
    // Vitest runs with import.meta.env.DEV true, like the dev server. A
    // production build has no /dev-login, so this account cannot exist there.
    setSession({ id: DEV_DEMO_USER_ID, name: 'Demo User' } as never, 'buyer');
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    await verifyStoredSession();

    expect(getSession()?.user.id).toBe(DEV_DEMO_USER_ID);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks nothing when there is no session to check', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await verifyStoredSession();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
