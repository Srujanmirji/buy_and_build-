import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { PremiumPage } from '../routes/PremiumPage';
import { resetPremiumCache } from '../../../shared/api/premium.api';
import { stubPremium } from '../../../test/premiumTestUtils';
import * as checkout from '../../../shared/lib/cashfree-checkout';

/**
 * The membership panel is shown only once an admin switches charging on, and
 * everything it says about the membership is the server's: closing the Cashfree
 * checkout never makes anyone a member by itself.
 */
vi.mock('../../../shared/stores/session.store', () => ({
  useSession: () => ({ user: { id: 'user-1' } }),
}));

afterEach(() => {
  resetPremiumCache();
  vi.restoreAllMocks();
});

const NONE = { isMember: false, state: 'none', renewsAt: null, endsAt: null };
const ACTIVE = {
  isMember: true,
  state: 'active',
  renewsAt: '2027-02-01T10:00:00.000Z',
  endsAt: null,
};

/** Answers /v1/premium (charging on) and the membership routes in order, and records what was asked. */
function stubMembership(answers: unknown[], owner = false, isPurchasable = true) {
  const asked: string[] = [];
  const queue = [...answers];
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!owner && url.includes('/v1/membership') && url.includes('plan=owner')) {
      // Owner plan is off here, and nobody holds one: it must not eat the viewer's answers.
      return Promise.resolve(new Response(JSON.stringify(NONE), { status: 200 }));
    }
    if (url.includes('/v1/membership')) {
      asked.push(`${init?.method ?? 'GET'} ${url}`);
      return Promise.resolve(new Response(JSON.stringify(queue.shift()), { status: 200 }));
    }
    if (url.includes('/v1/premium')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            isEnabled: true,
            isPurchasable,
            pricePaise: 49_900,
            isOwnerPurchasable: owner,
            ownerPricePaise: owner ? 99_900 : null,
            freeTrialMonths: 0,
            freeMonthlyReveals: 5,
            priceNotice: null,
          }),
          { status: 200 },
        ),
      );
    }
    return Promise.reject(new Error(`Unstubbed request in test: ${url}`));
  });
  return asked;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <PremiumPage />
    </MemoryRouter>,
  );
}

describe('membership on the Premium page', () => {
  it('offers to subscribe, and says nothing about free-during-launch, once charging is on', async () => {
    stubMembership([NONE]);
    const { container } = renderPage();

    expect(await screen.findByRole('button', { name: /become a member/i })).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/free during launch/i);
  });

  it('opens the checkout, then asks the server how it went rather than believing the checkout', async () => {
    const asked = stubMembership([
      NONE,
      { paymentSessionId: 'sess_1', isTestMode: true },
      // After the checkout: the server says Cashfree has not confirmed it.
      NONE,
    ]);
    const open = vi.spyOn(checkout, 'subscribeWithCashfree').mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /become a member/i }));

    await waitFor(() =>
      expect(open).toHaveBeenCalledWith({ paymentSessionId: 'sess_1', isTestMode: true }),
    );
    await waitFor(() => expect(asked.some((call) => call.includes('refresh=true'))).toBe(true));
    // A finished checkout that Cashfree has not confirmed is not a membership.
    expect(await screen.findByRole('button', { name: /become a member/i })).toBeInTheDocument();
    expect(screen.queryByText(/you’re a member/i)).not.toBeInTheDocument();
  });

  it('shows an active member the renewal date and a way to cancel', async () => {
    stubMembership([ACTIVE]);
    renderPage();

    expect(await screen.findByText(/you’re a member/i)).toBeInTheDocument();
    expect(screen.getByText(/renews on 1 february 2027/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel membership/i })).toBeInTheDocument();
  });

  it('cancelling keeps them a member to the paid date', async () => {
    stubMembership([
      ACTIVE,
      { isMember: true, state: 'cancelled', renewsAt: null, endsAt: '2027-02-01T10:00:00.000Z' },
    ]);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /cancel membership/i }));

    expect(await screen.findByText(/you stay a member until 1 february 2027/i)).toBeInTheDocument();
  });

  it('tells a member whose payment failed, instead of looking fine', async () => {
    stubMembership([{ isMember: false, state: 'on_hold', renewsAt: null, endsAt: null }]);
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/last payment didn’t go through/i);
  });

  it('shows nothing to buy while charging is off', async () => {
    stubPremium({ isPurchasable: false });
    renderPage();

    expect(await screen.findByText(/free during launch/i)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps cancel for a paying member after charging is switched off', async () => {
    stubMembership([ACTIVE], false, false);
    renderPage();

    expect(await screen.findByRole('button', { name: /cancel membership/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /become a member/i })).not.toBeInTheDocument();
  });

  it('offers the owner plan on its own, and starts it as the owner plan, not the viewer one', async () => {
    // First answer is the viewer panel's, second the owner panel's.
    const asked = stubMembership(
      [NONE, NONE, { paymentSessionId: 'sess_owner', isTestMode: true }, NONE],
      true,
    );
    vi.spyOn(checkout, 'subscribeWithCashfree').mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText(/for owners/i)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /get the owner plan/i }));

    await waitFor(() =>
      expect(asked.some((call) => call === 'POST /v1/membership/subscribe?plan=owner')).toBe(true),
    );
    expect(asked.filter((call) => call.includes('subscribe?plan=viewer'))).toEqual([]);
  });

  it('shows no owner plan while owners cannot buy it', async () => {
    stubMembership([NONE]);
    renderPage();

    await screen.findByRole('button', { name: /become a member/i });
    expect(screen.queryByText(/for owners/i)).not.toBeInTheDocument();
  });
});
