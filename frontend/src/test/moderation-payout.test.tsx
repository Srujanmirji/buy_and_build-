import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ListingModerationQueue } from '../features/admin/components/ListingModerationQueue';
import { ReferralService } from '../features/referral/referralService';
import { DEMO_AGENT_CODE } from '../features/referral/referralFixtures';
import type { ModerationItem } from '../features/admin/fixtures';

/**
 * Drives the admin queue rather than the service, because the service was
 * already correct and the bug was in the wiring: the queue never passed
 * `postedByAgentCode`, so the self-referral rule silently did not apply on the
 * one code path that actually pays money.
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

  it('pays the referring agent when someone else posted the listing', () => {
    render(<ListingModerationQueue items={[{ ...base, referralCode: DEMO_AGENT_CODE }]} />);

    approveFirst();

    expect(ReferralService.getBalancePoints(DEMO_AGENT_CODE)).toBe(400);
    expect(screen.getByTestId('payout-notice')).toHaveTextContent('₹400 credited');
  });

  it('pays nothing when the agent posted under their own code', () => {
    render(
      <ListingModerationQueue
        items={[
          {
            ...base,
            referralCode: DEMO_AGENT_CODE,
            postedByAgentCode: DEMO_AGENT_CODE,
          },
        ]}
      />,
    );

    approveFirst();

    expect(ReferralService.getBalancePoints(DEMO_AGENT_CODE)).toBe(0);
    expect(screen.getByTestId('payout-notice')).toHaveTextContent('self referral');
  });

  it('pays nothing when no referral code was quoted', () => {
    render(<ListingModerationQueue items={[base]} />);

    approveFirst();

    expect(ReferralService.getLedger()).toHaveLength(0);
    expect(screen.queryByTestId('payout-notice')).not.toBeInTheDocument();
  });

  it('shows the cost on the card before the approve click', () => {
    render(<ListingModerationQueue items={[{ ...base, referralCode: DEMO_AGENT_CODE }]} />);

    // Approving spends real money; the moderator should see that up front.
    expect(screen.getByTestId('referral-cost-mod-test')).toHaveTextContent(
      `Pays ₹400 → ${DEMO_AGENT_CODE}`,
    );
  });
});
