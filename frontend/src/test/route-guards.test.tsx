import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { RequireAuth } from '../app/RequireAuth';
import { clearSession } from '../lib/sessionStore';
import { signInAsAdmin, signInAsBuyer } from './sessionTestUtils';

/**
 * These use the declarative MemoryRouter rather than createMemoryRouter.
 *
 * The data router cannot navigate at all under this jsdom setup: it builds a
 * `Request` with jsdom's AbortSignal, and Node's undici rejects it with
 * "Expected signal to be an instance of AbortSignal". That breaks
 * `router.navigate()`, loader `redirect()`, and `<Navigate>` alike — it is an
 * environment limitation, not an app bug (a real browser has one consistent
 * AbortSignal). Guard behaviour is therefore asserted here, at the component
 * level, where navigation works.
 */

function renderGuarded(path: string, role?: 'buyer' | 'admin') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/account"
          element={
            <RequireAuth>
              <div data-testid="protected">Account content</div>
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth role={role}>
              <div data-testid="protected">Admin content</div>
            </RequireAuth>
          }
        />
        <Route path="/auth" element={<div data-testid="auth-page">Sign in</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth route guard', () => {
  beforeEach(() => {
    localStorage.clear();
    clearSession();
  });

  it('sends an anonymous visitor to sign-in instead of the account page', async () => {
    renderGuarded('/account');

    await waitFor(() => expect(screen.getByTestId('auth-page')).toBeInTheDocument());
    expect(screen.queryByTestId('protected')).not.toBeInTheDocument();
  });

  it('lets a signed-in buyer through to the account page', async () => {
    signInAsBuyer();
    renderGuarded('/account');

    expect(await screen.findByTestId('protected')).toHaveTextContent('Account content');
    expect(screen.queryByTestId('auth-page')).not.toBeInTheDocument();
  });

  it('refuses the admin console to a signed-in buyer', async () => {
    signInAsBuyer();
    renderGuarded('/admin', 'admin');

    expect(await screen.findByRole('alert')).toHaveTextContent('Not authorised');
    expect(screen.queryByTestId('protected')).not.toBeInTheDocument();
  });

  it('admits an operations user to the admin console', async () => {
    signInAsAdmin();
    renderGuarded('/admin', 'admin');

    expect(await screen.findByTestId('protected')).toHaveTextContent('Admin content');
  });

  it('does not render protected content while deciding', () => {
    signInAsBuyer();
    const { container } = renderGuarded('/admin', 'admin');

    // A buyer must never see admin markup, not even for one frame.
    expect(container.textContent).not.toContain('Admin content');
  });

  it('treats a tampered session as signed out', async () => {
    localStorage.setItem('buybuild_session_v1', JSON.stringify({ user: {}, role: 'admin' }));
    renderGuarded('/admin', 'admin');

    await waitFor(() => expect(screen.getByTestId('auth-page')).toBeInTheDocument());
    expect(screen.queryByTestId('protected')).not.toBeInTheDocument();
  });
});
