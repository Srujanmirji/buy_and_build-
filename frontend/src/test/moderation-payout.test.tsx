import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ListingModerationQueue } from '../features/admin/components/ListingModerationQueue';
import { ReferralService } from '../features/referral/referralService';
import { DEMO_AGENT_CODE } from '../features/referral/referralFixtures';
import type { ModerationItem } from '../features/admin/fixtures';

/**
 * Drives the admin queue rather than the service, because the service was
 * already correct once and the bug was in the wiring: the queue did not pass
 * who posted, so the rule silently did not apply on the one code path that
 * actually pays money.
 */

const base: ModerationItem = {
  id: 'mod-test',
  type: 'property',
  title: 'Test listing',
  sellerName: 'Test Seller',
  locality: 'Vidyanagar',
  submittedAt: '2026-08-12T10:00:00Z',
  status: 'pending',
  details: 'Test details',
};

function approveFirst() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Approve Listing' })[0]);
}

describe('Moderation approval → referral payout', () => {
  beforeEach(() => {
    localStorage.clear();
    ReferralService.reset();
  });

  it('pays the agent when an approved listing quotes their code', () => {
    render(
      <ListingModerationQueue
        items={[{ ...base, referralCode: DEMO_AGENT_CODE, postedByUserId: 'user-new' }]}
      />,
    );
    approveFirst();

    expect(ReferralService.getBalancePoints(DEMO_AGENT_CODE)).toBe(400);
    expect(screen.getByTestId('payout-notice')).toHaveTextContent('₹400 credited');
  });

  it("pays again on that same user's second listing", () => {
    // Per listing, not per person — posting history is irrelevant.
    const { unmount } = render(
      <ListingModerationQueue
        items={[{ ...base, referralCode: DEMO_AGENT_CODE, postedByUserId: 'user-a' }]}
      />,
    );
    approveFirst();
    expect(ReferralService.getBalancePoints(DEMO_AGENT_CODE)).toBe(400);
    unmount();

    render(
      <ListingModerationQueue
        items={[
          { ...base, id: 'mod-second', referralCode: DEMO_AGENT_CODE, postedByUserId: 'user-a' },
        ]}
      />,
    );
    approveFirst();

    expect(ReferralService.getBalancePoints(DEMO_AGENT_CODE)).toBe(800);
    expect(screen.getByTestId('payout-notice')).toHaveTextContent('₹400 credited');
  });

  it('pays nothing when the agent posts under their own account', () => {
    render(
      <ListingModerationQueue
        items={[
          {
            ...base,
            referralCode: DEMO_AGENT_CODE,
            postedByUserId: 'user-agent-rajesh',
            postedByAgentCode: DEMO_AGENT_CODE,
          },
        ]}
      />,
    );
    approveFirst();

    expect(ReferralService.getBalancePoints(DEMO_AGENT_CODE)).toBe(0);
    expect(screen.getByTestId('payout-notice')).toHaveTextContent('self referral');
  });

  it('stays quiet when no code was quoted', () => {
    render(<ListingModerationQueue items={[{ ...base, postedByUserId: 'user-no-code' }]} />);
    approveFirst();

    expect(ReferralService.getLedger()).toHaveLength(0);
    expect(screen.queryByTestId('payout-notice')).not.toBeInTheDocument();
  });

  it('shows the cost only where approving would actually pay', () => {
    render(
      <ListingModerationQueue
        items={[
          { ...base, referralCode: DEMO_AGENT_CODE, postedByUserId: 'user-new' },
          { ...base, id: 'mod-nocode', postedByUserId: 'user-other' },
        ]}
      />,
    );

    // Approving spends real money — the moderator sees it before clicking.
    expect(screen.getByTestId('referral-cost-mod-test')).toHaveTextContent(
      `Pays ₹400 → ${DEMO_AGENT_CODE}`,
    );
    // No code quoted, so approving that one costs nothing.
    expect(screen.queryByTestId('referral-cost-mod-nocode')).not.toBeInTheDocument();
  });
});
