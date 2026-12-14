import { describe, expect, test, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AuthPage } from '../routes/AuthPage';
import { clearSession, getSession } from '../../../shared/stores/session.store';
import type { SessionRole } from '../../../shared/stores/session.store';
import type { UserProfile } from '../../../shared/types/auth';

// isOnboarded matters: without it AuthPage correctly sends the user to the
// onboarding step instead of their landing page, and the redirect never runs.
const USER = { id: 'u1', name: 'Ravi', phone: '9876543210', isOnboarded: true } as UserProfile;

/**
 * Stands in for the OTP form, which needs the MSG91 widget. The behaviour under
 * test is what AuthPage does with the role it is handed, not how the code was
 * collected.
 */
vi.mock('../components/LoginForm', () => ({
  LoginForm: ({
    onLoginSuccess,
  }: {
    onLoginSuccess: (user: UserProfile, isNew: boolean, role: SessionRole) => void;
  }) => (
    <div>
      {(['buyer', 'admin', 'driver', 'verifier'] as const).map((role) => (
        <button key={role} type="button" onClick={() => onLoginSuccess(USER, false, role)}>
          sign in as {role}
        </button>
      ))}
    </div>
  ),
}));

function renderAuth() {
  // The destinations have to exist for a redirect to land anywhere. They are
  // stubs: what is under test is where AuthPage sends people, not what those
  // screens render.
  const router = createMemoryRouter(
    [
      { path: '/auth', element: <AuthPage /> },
      { path: '/admin', element: <p>console</p> },
      { path: '/account', element: <p>account</p> },
      { path: '/verify', element: <p>verification</p> },
    ],
    { initialEntries: ['/auth'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('what signing in actually stores', () => {
  beforeEach(() => clearSession());

  /**
   * The failure this guards: `setSession(user)` defaulted the role to `buyer`,
   * so the server could say "admin" and the browser would forget. The console
   * was reachable only through the dev-only login page, which sets no server
   * cookie — so the UI appeared and every request behind it returned 401.
   */
  test('an admin signing in is stored as an admin, not a buyer', async () => {
    renderAuth();

    screen.getByRole('button', { name: /sign in as admin/i }).click();

    await waitFor(() => expect(getSession()?.role).toBe('admin'));
  });

  test('a driver keeps their role too', async () => {
    renderAuth();

    screen.getByRole('button', { name: /sign in as driver/i }).click();

    await waitFor(() => expect(getSession()?.role).toBe('driver'));
  });

  test('an admin lands in the console rather than the shop', async () => {
    const router = renderAuth();

    screen.getByRole('button', { name: /sign in as admin/i }).click();

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
  });

  test('a verifier stays signed in as one and lands on the verification queue', async () => {
    const router = renderAuth();

    screen.getByRole('button', { name: /sign in as verifier/i }).click();

    await waitFor(() => expect(router.state.location.pathname).toBe('/verify'));
    expect(getSession()?.role).toBe('verifier');
  });

  test('a buyer still lands on their account', async () => {
    const router = renderAuth();

    screen.getByRole('button', { name: /sign in as buyer/i }).click();

    await waitFor(() => expect(router.state.location.pathname).toBe('/account'));
  });
});
