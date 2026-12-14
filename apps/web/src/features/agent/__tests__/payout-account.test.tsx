import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as otp from '../../../shared/api/otp-auth.api';
import * as api from '../../../shared/api/referral.api';
import { setSession } from '../../../shared/stores/session.store';
import { PayoutAccountCard } from '../components/PayoutAccountCard';
import { payoutAccountErrors, toPayoutAccountRequest } from '../payout-account-form';

const AGENT = { id: 'u1', name: 'Asha', phone: '+919845012345', isOnboarded: true };
const SAVED = {
  accountName: 'Asha Rao',
  accountLast4: '7890',
  ifsc: 'HDFC0001234',
  updatedAt: '2026-12-14T06:00:00.000Z',
};

async function fillIn(
  user: ReturnType<typeof userEvent.setup>,
  number = '0012 3456 7890',
  again = number,
) {
  await user.type(await screen.findByLabelText('Account holder’s name'), 'Asha  Rao');
  await user.type(screen.getByLabelText('IFSC'), 'hdfc0001234');
  await user.type(screen.getByLabelText('Account number'), number);
  await user.type(screen.getByLabelText('Account number again'), again);
}

async function typeCode(user: ReturnType<typeof userEvent.setup>) {
  for (const [index, digit] of [...'123456'].entries()) {
    await user.type(screen.getByLabelText(`Digit ${index + 1}`), digit);
  }
}

describe("An agent's payout account", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    setSession(AGENT as never);
    vi.spyOn(otp, 'checkOtpAllowance').mockResolvedValue(undefined);
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined);
    vi.spyOn(otp, 'verifyPhoneOtpToken').mockResolvedValue('msg91-token');
  });

  test('with none on file, asks for one, confirms with a code to the account’s number, then shows it masked', async () => {
    vi.spyOn(api, 'fetchMyPayoutAccount').mockResolvedValue({ account: null });
    vi.spyOn(api, 'setMyPayoutAccount').mockResolvedValue(SAVED);
    const onSaved = vi.fn();
    const user = userEvent.setup();
    render(<PayoutAccountCard onSaved={onSaved} />);

    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Text a code to +91 9845012345' }));
    await waitFor(() => expect(otp.sendPhoneOtp).toHaveBeenCalledWith('9845012345'));
    expect(screen.getByText(/save the account ending/)).toHaveTextContent('ending 7890');

    await typeCode(user);

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Payouts now go to the account ending 7890.',
    );
    expect(api.setMyPayoutAccount).toHaveBeenCalledWith({
      accountName: 'Asha Rao',
      accountNumber: '001234567890',
      ifsc: 'HDFC0001234',
      accessToken: 'msg91-token',
    });
    expect(screen.getByText('7890')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/001234567890|0012 3456 7890/)).not.toBeInTheDocument();
    expect(onSaved).toHaveBeenCalled();
    // The number is never kept in the browser.
    expect(JSON.stringify({ ...localStorage })).not.toContain('7890');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('7890');
  });

  test('says what to fix before any code is texted, and takes the agent to it', async () => {
    vi.spyOn(api, 'fetchMyPayoutAccount').mockResolvedValue({ account: null });
    const user = userEvent.setup();
    render(<PayoutAccountCard onSaved={vi.fn()} />);

    await fillIn(user, '001234567890', '001234567891');
    await user.click(screen.getByRole('button', { name: /Text a code/ }));

    expect(screen.getByLabelText('Account number again')).toHaveFocus();
    expect(screen.getByText('The two account numbers do not match.')).toBeInTheDocument();
    expect(otp.sendPhoneOtp).not.toHaveBeenCalled();
  });

  test('goes to the first wrong field as it appears, already marked wrong', async () => {
    vi.spyOn(api, 'fetchMyPayoutAccount').mockResolvedValue({ account: null });
    const user = userEvent.setup();
    render(<PayoutAccountCard onSaved={vi.fn()} />);

    await user.type(await screen.findByLabelText('Account holder’s name'), 'Asha Rao');
    await user.type(screen.getByLabelText('Account number'), '123');
    await user.click(screen.getByRole('button', { name: /Text a code/ }));

    // IFSC comes before the account number on the page.
    const ifsc = screen.getByLabelText('IFSC');
    expect(ifsc).toHaveFocus();
    expect(ifsc).toHaveAttribute('aria-invalid', 'true');
  });

  test('Change starts at the first field, and Cancel returns to Change', async () => {
    vi.spyOn(api, 'fetchMyPayoutAccount').mockResolvedValue({ account: SAVED });
    const user = userEvent.setup();
    render(<PayoutAccountCard onSaved={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: 'Change' }));
    expect(screen.getByLabelText('Account holder’s name')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Change' })).toHaveFocus();
  });

  test('with one on file, shows it masked, and Change keeps it until a new one is saved', async () => {
    vi.spyOn(api, 'fetchMyPayoutAccount').mockResolvedValue({ account: SAVED });
    const user = userEvent.setup();
    render(<PayoutAccountCard onSaved={vi.fn()} />);

    expect(await screen.findByText('7890')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByText(/Ones already requested keep the old account/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('7890')).toBeInTheDocument();
  });

  test('a load failure is said, with a way to try again, not shown as no account', async () => {
    vi.spyOn(api, 'fetchMyPayoutAccount').mockRejectedValueOnce(new Error('Offline'));
    render(<PayoutAccountCard onSaved={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    expect(screen.queryByLabelText('Account number')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('The payout account form rules', () => {
  const good = {
    accountName: 'Asha Rao',
    accountNumber: '001234567890',
    confirmNumber: '001234567890',
    ifsc: 'HDFC0001234',
  };

  test('accept a real account, and send it tidied', () => {
    expect(payoutAccountErrors(good)).toEqual({});
    expect(
      toPayoutAccountRequest({ ...good, accountNumber: '0012-3456 7890', ifsc: ' hdfc0001234 ' }),
    ).toEqual({
      accountName: 'Asha Rao',
      accountNumber: '001234567890',
      ifsc: 'HDFC0001234',
    });
  });

  test('refuse what the server would, by field', () => {
    expect(payoutAccountErrors({ ...good, ifsc: 'HDFC1001234' }).ifsc).toBeDefined();
    expect(
      payoutAccountErrors({ ...good, accountNumber: '12345678', confirmNumber: '12345678' })
        .accountNumber,
    ).toBeDefined();
    expect(payoutAccountErrors({ ...good, accountName: 'Asha 1234' }).accountName).toBeDefined();
    expect(
      payoutAccountErrors({ ...good, confirmNumber: '001234567899' }).confirmNumber,
    ).toBeDefined();
  });
});
