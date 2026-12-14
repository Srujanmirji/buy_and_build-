import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReferralAdminView } from '../components/ReferralAdminView';
import { useState } from 'react';
import { ReferralCodeInput } from '../../../shared/components/ReferralCodeInput';

/** Controlled component: without a real owner for `value`, typing does nothing. */
function CodeInputHarness() {
  const [code, setCode] = useState('');
  return <ReferralCodeInput value={code} onChange={setCode} />;
}

vi.mock('../../../shared/api/referral.api', () => ({
  fetchReferralAdminOverview: vi.fn(),
  updateReferralSettings: vi.fn(),
  updateReferralAgent: vi.fn(),
  settleWithdrawal: vi.fn(),
  revealWithdrawalPayoutAccount: vi.fn(),
  checkReferralCode: vi.fn(),
}));

const OVERVIEW = {
  settings: { withdrawalThresholdPoints: 500, isRedemptionPausedGlobally: false, pointsPerApprovedListing: 400 },
  agents: [
    { code: 'BNBLIVE1', agentName: 'Rajesh Kumar', balancePoints: 800, isApproved: true,
      isRemoved: false, isRedemptionBlocked: false },
  ],
  pendingWithdrawals: [
    { id: 'w-1', agentCode: 'BNBLIVE1', points: 800, status: 'requested',
      requestedAt: '2026-08-18T10:00:00.000Z',
      payee: { accountName: 'R Kumar', accountLast4: '7890', ifsc: 'HDFC0001234' } },
  ],
};

describe('Referral admin console', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the programme the server holds, not one from this browser', async () => {
    const { fetchReferralAdminOverview } = await import('../../../shared/api/referral.api');
    vi.mocked(fetchReferralAdminOverview).mockResolvedValue(OVERVIEW as never);

    render(<ReferralAdminView />);

    expect(await screen.findByText('BNBLIVE1')).toBeInTheDocument();
    expect(screen.getByText('Rajesh Kumar')).toBeInTheDocument();
  });

  it('sends a threshold change to the server', async () => {
    // The failure this guards: an admin raising the threshold in their own
    // browser while the ledger goes on paying at the old one.
    const user = userEvent.setup();
    const { fetchReferralAdminOverview, updateReferralSettings } = await import(
      '../../../shared/api/referral.api'
    );
    vi.mocked(fetchReferralAdminOverview).mockResolvedValue(OVERVIEW as never);
    vi.mocked(updateReferralSettings).mockResolvedValue(OVERVIEW.settings as never);

    render(<ReferralAdminView />);
    const input = await screen.findByLabelText(/Withdrawal threshold/i);
    await user.clear(input);
    await user.type(input, '750');
    await user.click(screen.getByRole('button', { name: /Save threshold/i }));

    await waitFor(() =>
      expect(vi.mocked(updateReferralSettings)).toHaveBeenCalledWith({
        withdrawalThresholdPoints: 750,
      }),
    );
  });

  it('settles a withdrawal through the server', async () => {
    const user = userEvent.setup();
    const { fetchReferralAdminOverview, settleWithdrawal } = await import(
      '../../../shared/api/referral.api'
    );
    vi.mocked(fetchReferralAdminOverview).mockResolvedValue(OVERVIEW as never);
    vi.mocked(settleWithdrawal).mockResolvedValue({} as never);

    render(<ReferralAdminView />);
    await user.type(await screen.findByLabelText(/Bank reference \(UTR\)/i), 'UTR123456789');
    await user.click(screen.getByRole('button', { name: /Mark paid/i }));

    await waitFor(() =>
      expect(vi.mocked(settleWithdrawal)).toHaveBeenCalledWith('w-1', {
        status: 'paid',
        transferReference: 'UTR123456789',
      }),
    );
  });

  it('will not mark a withdrawal paid without the bank reference', async () => {
    const user = userEvent.setup();
    const { fetchReferralAdminOverview, settleWithdrawal } = await import(
      '../../../shared/api/referral.api'
    );
    vi.mocked(fetchReferralAdminOverview).mockResolvedValue(OVERVIEW as never);

    render(<ReferralAdminView />);
    await user.click(await screen.findByRole('button', { name: /Mark paid/i }));

    expect(await screen.findByText(/Enter the bank’s reference/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Bank reference \(UTR\)/i)).toHaveFocus();
    expect(vi.mocked(settleWithdrawal)).not.toHaveBeenCalled();
  });

  it('shows who to pay masked, and the full number only when asked', async () => {
    const user = userEvent.setup();
    const { fetchReferralAdminOverview, revealWithdrawalPayoutAccount } = await import(
      '../../../shared/api/referral.api'
    );
    vi.mocked(fetchReferralAdminOverview).mockResolvedValue(OVERVIEW as never);
    vi.mocked(revealWithdrawalPayoutAccount).mockResolvedValue({
      accountName: 'Rajesh Kumar',
      accountNumber: '001234567890',
      ifsc: 'HDFC0001234',
    });

    render(<ReferralAdminView />);
    expect(await screen.findByText('ending 7890')).toBeInTheDocument();
    expect(screen.queryByText('001234567890')).not.toBeInTheDocument();
    expect(vi.mocked(revealWithdrawalPayoutAccount)).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Show full number/i }));

    expect(await screen.findByText('001234567890')).toBeInTheDocument();
    expect(vi.mocked(revealWithdrawalPayoutAccount)).toHaveBeenCalledWith('w-1');
  });

  it('says so when the programme cannot be loaded, instead of showing an empty one', async () => {
    const { fetchReferralAdminOverview } = await import('../../../shared/api/referral.api');
    vi.mocked(fetchReferralAdminOverview).mockRejectedValue(new Error('Admin access required'));

    render(<ReferralAdminView />);

    expect(await screen.findByTestId('referral-admin-error')).toHaveTextContent(/Admin access/i);
  });
});

describe('Referral code entry', () => {
  beforeEach(() => vi.clearAllMocks());

  it('accepts a real agent code, which the old local list rejected', async () => {
    // BNBLIVE1 exists in the database and was never in the fixture list, so
    // every seller quoting it was told it was invalid.
    const user = userEvent.setup();
    const { checkReferralCode } = await import('../../../shared/api/referral.api');
    vi.mocked(checkReferralCode).mockResolvedValue({
      isUsable: true,
      agentName: 'Rajesh Kumar',
      reason: null,
    } as never);

    render(<CodeInputHarness />);
    await user.type(screen.getByLabelText(/Referral code/i), 'BNBLIVE1');
    await user.tab();

    expect(await screen.findByText(/Rajesh Kumar/)).toBeInTheDocument();
    expect(vi.mocked(checkReferralCode)).toHaveBeenCalledWith('BNBLIVE1');
  });

  it('says so when the server answers that the code is your own', async () => {
    // The server knows who is asking; the form no longer guesses the code.
    const user = userEvent.setup();
    const { checkReferralCode } = await import('../../../shared/api/referral.api');
    vi.mocked(checkReferralCode).mockResolvedValue({
      isUsable: false,
      agentName: null,
      reason: 'own_code',
    } as never);

    render(<CodeInputHarness />);
    await user.type(screen.getByLabelText(/Referral code/i), 'bnblive1');
    await user.tab();

    expect(await screen.findByText(/cannot use your own referral code/i)).toBeInTheDocument();
    expect(vi.mocked(checkReferralCode)).toHaveBeenCalledWith('BNBLIVE1');
  });

  it('does not call a failed check a bad code', async () => {
    // A network failure must not tell a seller their referrer is invalid.
    const user = userEvent.setup();
    const { checkReferralCode } = await import('../../../shared/api/referral.api');
    vi.mocked(checkReferralCode).mockRejectedValue(new Error('offline'));

    render(<CodeInputHarness />);
    await user.type(screen.getByLabelText(/Referral code/i), 'BNBLIVE1');
    await user.tab();

    await waitFor(() => expect(vi.mocked(checkReferralCode)).toHaveBeenCalled());
    expect(screen.queryByText(/do not recognise/i)).not.toBeInTheDocument();
  });
});
