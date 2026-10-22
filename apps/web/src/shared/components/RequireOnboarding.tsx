import { Navigate, useLocation } from 'react-router';
import { useSession } from '../stores/session.store';

/**
 * Onboarding is compulsory once you have signed in.
 *
 * Verifying a phone number created the account, but the five answers behind it
 * — what you are building, where, how fast you need delivery — are what make
 * the marketplace show anything relevant. Someone who skipped them saw a
 * generic site and had no reason to come back.
 *
 * Previously the wizard could simply be navigated away from: the header, the
 * bottom nav and the browser's back button all still worked, and closing the
 * tab left a half-made account that signed straight in next time.
 *
 * So an unfinished account is sent back to the wizard from every route. Closing
 * the tab changes nothing, because the check is on the account rather than on
 * anything the browser remembers.
 *
 * Two ways out, deliberately, so this redirects rather than traps:
 *   - finish the wizard
 *   - sign out, which the wizard offers
 *
 * This is a client-side gate. It shapes the journey; it does not secure
 * anything. Endpoints that should refuse an unfinished account have to say so
 * themselves — see RequireAuth for the same caveat.
 */
export function RequireOnboarding({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const location = useLocation();

  // /auth is where the wizard lives, so it must stay reachable or the redirect
  // would chase its own tail.
  const isAuthRoute = location.pathname.startsWith('/auth');

  if (session && !session.user.isOnboarded && !isAuthRoute) {
    // Where they were going, so finishing the wizard takes them back to it:
    // someone who signed in to post a property or see a number should land
    // there again, not on their account page.
    const here = `${location.pathname}${location.search}${location.hash}`;
    const back = here === '/' ? '' : `&redirect=${encodeURIComponent(here)}`;
    return <Navigate to={`/auth?mode=onboarding${back}`} replace />;
  }

  return <>{children}</>;
}
