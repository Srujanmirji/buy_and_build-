import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router';
import App from '../../root';
import { getSession, setSession, signOut, verifyStoredSession } from '../stores/session.store';
import { verifyPhoneOtp } from '../api/otp-auth.api';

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

    expect(fetchMock).toHaveBeenCalledWith(
      '/v1/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    expect(getSession()).toBeNull();
  });

  it('removes the forms kept for this tab', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    sessionStorage.setItem('bnb:draft:request:user-1', '{}');
    sessionStorage.setItem('buybuild_requirement_draft_v1', '{}');
    sessionStorage.setItem('unrelated', 'x');

    await signOut();

    expect(Object.keys(sessionStorage)).toEqual(['unrelated']);
    sessionStorage.clear();
  });

  it('still signs you out locally when the request fails', async () => {
    // Being stuck in an account you asked to leave is worse than a stale
    // server session, which expires on its own.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await signOut();

    expect(getSession()).toBeNull();
  });
});

/**
 * The cookie is HttpOnly: only the server can end it. A sign-out that did not
 * get there is remembered and sent again.
 */
describe('a sign-out that does not reach the server', () => {
  const LOGOUT = ['/v1/auth/logout', { method: 'POST', credentials: 'include' }] as const;
  const answered = () => vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

  beforeEach(() => {
    localStorage.clear();
    setSession({ id: 'user-1', name: 'Srujan' } as never);
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['offline', () => Promise.reject(new Error('offline'))],
    ['answered 502', () => Promise.resolve(new Response(null, { status: 502 }))],
  ])('is sent again on the next page load when %s, until it succeeds', async (_name, failure) => {
    vi.stubGlobal('fetch', vi.fn(failure));
    await signOut();
    await verifyStoredSession(); // still failing: it stays pending

    const fetchMock = answered();
    vi.stubGlobal('fetch', fetchMock);
    await verifyStoredSession();
    await verifyStoredSession();

    // The retry also carries a signal, so that a sign-in can cancel it.
    expect(fetchMock.mock.calls).toEqual([[LOGOUT[0], expect.objectContaining(LOGOUT[1])]]);
  });

  it('is sent again when the connection returns', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await signOut();
    render(createElement(MemoryRouter, null, createElement(App)));

    const fetchMock = answered();
    vi.stubGlobal('fetch', fetchMock);
    window.dispatchEvent(new Event('online'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(LOGOUT[0], expect.objectContaining(LOGOUT[1])));
  });

  /** A retry that the server never answers, and the signal it was sent with. */
  async function hangingRetry() {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await signOut();
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);
    void verifyStoredSession();
    return { fetchMock, signal: fetchMock.mock.calls[0]?.[1]?.signal };
  }

  it('is cancelled by a sign-in, so a late answer cannot end the new session', async () => {
    const { signal } = await hangingRetry();
    setSession({ id: 'user-2', name: 'Asha' } as never);
    expect(signal?.aborted).toBe(true);
  });

  it('is cancelled before a code is exchanged for a session', async () => {
    const { fetchMock, signal } = await hangingRetry();
    let wasCancelled: boolean | undefined;
    fetchMock.mockImplementation(() => {
      wasCancelled = signal?.aborted;
      return Promise.reject(new Error('stop here'));
    });

    await expect(verifyPhoneOtp('9845012345', '123456', true)).rejects.toThrow('Could not reach');
    expect(wasCancelled).toBe(true);
  });

  it('is given up after a while', async () => {
    vi.useFakeTimers();
    const { signal } = await hangingRetry();
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(signal?.aborted).toBe(true);
    vi.useRealTimers();
  });

  it('is dropped once someone signs in, so it cannot end their session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await signOut();

    setSession({ id: 'user-2', name: 'Asha' } as never);
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await verifyStoredSession();

    expect(fetchMock).not.toHaveBeenCalledWith(LOGOUT[0], expect.anything());
    expect(getSession()?.user.id).toBe('user-2');
    localStorage.removeItem('buybuild_session_v1');
    fetchMock.mockClear();
    await verifyStoredSession();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
