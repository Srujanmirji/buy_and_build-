import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { clearSession } from '../shared/stores/session.store';
import { signInAsAdmin, signInAsBuyer, signInAsVerifier } from './sessionTestUtils';

/**
 * These drive the real route config from routes.ts rather than a
 * stand-in, so removing a guard there fails a test here.
 *
 * Data-router navigation under jsdom depends on the Request shim in setup.ts —
 * without it every redirect silently no-ops and these tests would pass for the
 * wrong reason. The `redirects` assertions below check the resulting pathname,
 * not just the rendered markup, so a regression in that shim surfaces here.
 */
function renderRoute(path: string) {
  const memoryRouter = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<RouterProvider router={memoryRouter} />);
  return memoryRouter;
}

describe('Route guards', () => {
  beforeEach(() => {
    localStorage.clear();
    clearSession();
  });

  it('sends an anonymous visitor from /admin to sign-in, preserving the destination', async () => {
    const memoryRouter = renderRoute('/admin');

    await waitFor(() => expect(memoryRouter.state.location.pathname).toBe('/auth'));
    expect(memoryRouter.state.location.search).toContain('redirect=%2Fadmin');
    expect(await screen.findByTestId('auth-page')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-page')).not.toBeInTheDocument();
  });

  it('sends an anonymous visitor from /account to sign-in', async () => {
    const memoryRouter = renderRoute('/account');

    await waitFor(() => expect(memoryRouter.state.location.pathname).toBe('/auth'));
    expect(screen.queryByRole('heading', { name: 'My Account' })).not.toBeInTheDocument();
  });

  it('refuses the admin console to a signed-in buyer without redirecting them away', async () => {
    signInAsBuyer();
    const memoryRouter = renderRoute('/admin');

    expect(await screen.findByRole('alert')).toHaveTextContent('Not authorised');
    expect(screen.queryByTestId('admin-page')).not.toBeInTheDocument();
    // A signed-in user gets told no, rather than being bounced to sign-in again.
    expect(memoryRouter.state.location.pathname).toBe('/admin');
  });

  it('admits a verifier to the verification page and not the admin console', async () => {
    signInAsVerifier();
    renderRoute('/verify');
    expect(await screen.findByTestId('verify-page')).toBeInTheDocument();
    cleanup();

    renderRoute('/admin');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not authorised');
    expect(screen.queryByTestId('admin-page')).not.toBeInTheDocument();
  });

  it('admits an admin to the verification page and refuses a buyer', async () => {
    signInAsAdmin();
    renderRoute('/verify');
    expect(await screen.findByTestId('verify-page')).toBeInTheDocument();
    cleanup();

    clearSession();
    signInAsBuyer();
    renderRoute('/verify');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not authorised');
    expect(screen.queryByTestId('verify-page')).not.toBeInTheDocument();
  });

  it('admits an operations user to the admin console', async () => {
    signInAsAdmin();
    renderRoute('/admin');

    expect(await screen.findByTestId('admin-page')).toBeInTheDocument();
  });

  it('admits a signed-in buyer to their account', async () => {
    signInAsBuyer();
    renderRoute('/account');

    expect(await screen.findByRole('heading', { name: 'My Account' })).toBeInTheDocument();
  });

  it('treats a tampered session as signed out', async () => {
    // Storage is user-writable: a hand-edited entry claiming admin must not pass.
    localStorage.setItem('buybuild_session_v1', JSON.stringify({ user: {}, role: 'admin' }));
    const memoryRouter = renderRoute('/admin');

    await waitFor(() => expect(memoryRouter.state.location.pathname).toBe('/auth'));
    expect(screen.queryByTestId('admin-page')).not.toBeInTheDocument();
  });

  it('leaves public marketplace routes reachable without a session', async () => {
    const memoryRouter = renderRoute('/materials');

    expect(
      await screen.findByRole('heading', { name: 'Construction Materials Marketplace' }),
    ).toBeInTheDocument();
    expect(memoryRouter.state.location.pathname).toBe('/materials');
  });
});
