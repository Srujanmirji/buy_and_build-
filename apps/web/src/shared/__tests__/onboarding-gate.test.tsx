import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { RequireOnboarding } from '../components/RequireOnboarding';
import { setSession } from '../stores/session.store';

/**
 * Verifying a phone number creates the account; the five onboarding answers are
 * what make the marketplace show anything relevant. The wizard could previously
 * be walked away from — header, bottom nav, back button — and closing the tab
 * left a half-made account that signed straight back in.
 */
function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="*"
          element={
            <RequireOnboarding>
              <Where />
            </RequireOnboarding>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

const HALF_MADE = { id: 'u1', name: 'Srujan', isOnboarded: false } as never;
const FINISHED = { id: 'u1', name: 'Srujan', isOnboarded: true } as never;

describe('Onboarding is compulsory', () => {
  beforeEach(() => localStorage.clear());

  it.each(['/', '/properties', '/materials', '/services', '/account'])(
    'sends an unfinished account back to the wizard from %s',
    (path) => {
      setSession(HALF_MADE, 'buyer');
      renderAt(path);

      expect(screen.getByTestId('where')).toHaveTextContent('/auth?mode=onboarding');
    },
  );

  it('remembers where it sent you from, so finishing the wizard brings you back', () => {
    setSession(HALF_MADE, 'buyer');
    renderAt('/properties/post?step=details');

    const where = new URL(screen.getByTestId('where').textContent ?? '', 'https://x.invalid');
    expect(where.pathname).toBe('/auth');
    expect(where.searchParams.get('mode')).toBe('onboarding');
    expect(where.searchParams.get('redirect')).toBe('/properties/post?step=details');
  });

  it('survives closing the tab, because the check is on the account', () => {
    // Nothing in the browser records "was mid-onboarding" — the stored session
    // says isOnboarded: false, which is what a fresh sign-in returns too.
    setSession(HALF_MADE, 'buyer');
    renderAt('/');

    expect(screen.getByTestId('where')).toHaveTextContent('/auth?mode=onboarding');
  });

  it('leaves /auth reachable, or the redirect would chase itself', () => {
    setSession(HALF_MADE, 'buyer');
    renderAt('/auth?mode=onboarding');

    expect(screen.getByTestId('where')).toHaveTextContent('/auth?mode=onboarding');
  });

  it('lets a finished account go anywhere', () => {
    setSession(FINISHED, 'buyer');
    renderAt('/properties');

    expect(screen.getByTestId('where')).toHaveTextContent('/properties');
  });

  it('does not gate a signed-out visitor', () => {
    // Browsing without an account is the whole point of a marketplace.
    renderAt('/properties');

    expect(screen.getByTestId('where')).toHaveTextContent('/properties');
  });
});
