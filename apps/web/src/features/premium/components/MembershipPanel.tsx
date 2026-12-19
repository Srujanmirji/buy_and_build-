import { useCallback, useEffect, useState } from 'react';
import type { Membership, MembershipPlan } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { ApiError } from '../../../shared/api/problem';
import {
  cancelMembership,
  fetchMembership,
  startMembership,
} from '../../../shared/api/membership.api';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { useSession } from '../../../shared/stores/session.store';
import { subscribeWithCashfree } from '../../../shared/lib/cashfree-checkout';

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; membership: Membership };

const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const formatDate = (iso: string) => DATE.format(new Date(iso));

/** What each plan is called and what it does for the person paying. */
const COPY: Record<
  MembershipPlan,
  { signIn: string; isMember: string; benefit: string; start: string }
> = {
  viewer: {
    signIn: 'Sign in to become a member.',
    isMember: 'You’re a member',
    benefit: '',
    start: 'Become a member',
  },
  owner: {
    signIn: 'Sign in to list with an owner plan.',
    isMember: 'Your owner plan is active',
    benefit: 'People contact you without spending one of their free reveals.',
    start: 'Get the owner plan',
  },
};

/**
 * Buying, and ending, a paid membership.
 *
 * Shown only when an admin has switched charging on. Everything it says about
 * the membership comes from the server, which got it from Cashfree: coming
 * back from the checkout is never taken as "paid", it just asks again.
 */
export function MembershipPanel({
  pricePaise,
  plan = 'viewer',
}: {
  pricePaise: number;
  plan?: MembershipPlan;
}) {
  const copy = COPY[plan];
  const session = useSession();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  const refresh = useCallback(
    async (options: { refresh?: boolean } = {}) => {
      try {
        setLoad({ state: 'ready', membership: await fetchMembership({ ...options, plan }) });
      } catch {
        setLoad({ state: 'error' });
      }
    },
    [plan],
  );

  // Coming back from Cashfree's page lands here: ask the server how it went.
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) void refresh({ refresh: true });
  }, [userId, refresh]);

  if (!session) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-on-surface-variant">{copy.signIn}</p>
        <Button onClick={() => setIsSigningIn(true)}>Sign in</Button>
        <SignInDialog
          isOpen={isSigningIn}
          onClose={() => setIsSigningIn(false)}
          title="Sign in to subscribe"
          onSignedIn={() => setIsSigningIn(false)}
        />
      </div>
    );
  }

  if (load.state === 'loading') {
    return (
      <p role="status" className="text-sm font-bold text-on-surface-variant">
        Checking your membership…
      </p>
    );
  }

  if (load.state === 'error') {
    return (
      <p role="alert" className="text-sm font-bold text-error">
        We couldn’t check your membership right now. Please try again in a little while.
      </p>
    );
  }

  const { membership } = load;

  const run = async (action: () => Promise<void>, failure: string) => {
    setIsBusy(true);
    setProblem('');
    try {
      await action();
    } catch (cause) {
      setProblem(cause instanceof ApiError || cause instanceof Error ? cause.message : failure);
    } finally {
      setIsBusy(false);
    }
  };

  const subscribe = () =>
    run(async () => {
      await subscribeWithCashfree(await startMembership(plan));
      await refresh({ refresh: true });
    }, 'Could not start your membership.');

  const cancel = () =>
    run(async () => {
      setLoad({ state: 'ready', membership: await cancelMembership(plan) });
    }, 'Could not cancel your membership.');

  return (
    <div className="space-y-3">
      {membership.state === 'active' && (
        <>
          <p className="font-heading font-black text-lg text-primary">{copy.isMember}</p>
          {copy.benefit && <p className="text-sm text-on-surface-variant">{copy.benefit}</p>}
          {membership.renewsAt && (
            <p className="text-sm text-on-surface-variant">
              Renews on {formatDate(membership.renewsAt)} at {formatINR(pricePaise)} a month.
            </p>
          )}
          <Button variant="outline" isLoading={isBusy} onClick={cancel}>
            Cancel membership
          </Button>
        </>
      )}

      {membership.state === 'cancelled' && (
        <p className="text-sm text-on-surface-variant">
          Your membership is cancelled. You stay a member
          {membership.endsAt ? ` until ${formatDate(membership.endsAt)}` : ''}, and nothing more is
          charged.
        </p>
      )}

      {membership.state === 'pending' && (
        <>
          <p className="text-sm text-on-surface-variant">
            Your membership isn’t confirmed yet. If you approved it in your bank or UPI app, it can
            take a few minutes to show here.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button isLoading={isBusy} onClick={subscribe}>
              Continue to payment
            </Button>
            <Button variant="outline" onClick={() => void refresh({ refresh: true })}>
              Check again
            </Button>
          </div>
        </>
      )}

      {membership.state === 'on_hold' && (
        <>
          <p role="alert" className="text-sm font-bold text-error">
            Your last payment didn’t go through, so membership is paused. Fix it in your bank or UPI
            app, or cancel it and start again.
          </p>
          <Button variant="outline" isLoading={isBusy} onClick={cancel}>
            Cancel membership
          </Button>
        </>
      )}

      {(membership.state === 'none' || membership.state === 'expired') && (
        <>
          <p className="text-sm text-on-surface-variant">
            {formatINR(pricePaise)} a month, charged by your bank or UPI app each month. Cancel any
            time from this page.
            {copy.benefit && ` ${copy.benefit}`}
          </p>
          <Button isLoading={isBusy} onClick={subscribe}>
            {copy.start}
          </Button>
        </>
      )}

      {problem && (
        <p role="alert" className="text-sm font-bold text-error">
          {problem}
        </p>
      )}
    </div>
  );
}
