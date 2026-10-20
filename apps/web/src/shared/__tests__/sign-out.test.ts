import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSession, setSession, signOut } from '../stores/session.store';

/**
 * Signing out used to be a <Link> that navigated. The session cookie is
 * HttpOnly, so the browser could not clear it and the server kept accepting it
 * — pressing back put you straight back into the account.
 */
describe('Signing out', () => {
  beforeEach(() => {
    localStorage.clear();
    setSession({ id: 'user-1', name: 'Srujan' } as never);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('tells the server to revoke the session, not just the browser', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await signOut();

    expect(fetchMock).toHaveBeenCalledWith('/v1/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
    expect(getSession()).toBeNull();
  });

  it('still signs you out locally when the request fails', async () => {
    // Being stuck in an account you asked to leave is worse than a stale
    // server session, which expires on its own.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await signOut();

    expect(getSession()).toBeNull();
  });
});
