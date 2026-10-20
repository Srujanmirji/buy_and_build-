import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MobileHeader } from '../app/layouts/MobileHeader';
import { Header } from '../app/layouts/Header';
import { setSession } from '../shared/stores/session.store';

/**
 * Two ways to reach an account, and they disagreed: the bottom nav went to
 * /account while the header's account icon was hard-coded to /auth, so a
 * signed-in user tapping their own icon landed on the OTP screen.
 */
describe('Reaching your account', () => {
  beforeEach(() => localStorage.clear());

  it('sends a signed-in user to their account, not to sign-in', () => {
    setSession({ id: 'user-1', name: 'Srujan' } as never, 'buyer');

    render(
      <MemoryRouter>
        <MobileHeader />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /My account/i })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('link', { name: /^Sign in$/i })).not.toBeInTheDocument();
  });

  it('sends a signed-out visitor to sign in', () => {
    render(
      <MemoryRouter>
        <MobileHeader />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Sign in/i })).toHaveAttribute('href', '/auth');
  });

  it('agrees with the desktop header', () => {
    // The two headers held separate opinions about where the account lives.
    setSession({ id: 'user-1', name: 'Srujan' } as never, 'buyer');

    const { unmount } = render(
      <MemoryRouter>
        <MobileHeader />
      </MemoryRouter>,
    );
    const mobile = screen.getByRole('link', { name: /My account/i }).getAttribute('href');
    unmount();

    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    const desktop = screen.getAllByRole('link', { name: /account|Srujan/i })[0]?.getAttribute('href');

    expect(mobile).toBe('/account');
    expect(desktop).toBe('/account');
  });
});
