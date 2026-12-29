import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UnappliedPayment } from '@buybuild/contracts/types';

vi.mock('../admin.api');

import { ApiError } from '../../../shared/api/problem';
import {
  fetchUnappliedPayments,
  refundUnappliedPayment,
  resolveUnappliedPayment,
} from '../admin.api';
import { UnappliedPaymentsView } from '../components/UnappliedPaymentsView';

const OPEN: UnappliedPayment = {
  id: '11111111-1111-4111-8111-111111111111',
  orderCode: 'BNB-2026-000001',
  amountPaise: 256_050,
  reason: 'order_cancelled',
  status: 'open',
  refundAttempts: 0,
  refundFailure: null,
  createdAt: '2026-12-13T10:00:00.000Z',
  settledAt: null,
};
const REFUNDING: UnappliedPayment = {
  ...OPEN,
  id: '22222222-2222-4222-8222-222222222222',
  orderCode: null,
  reason: 'earlier_attempt',
  status: 'refunding',
  refundAttempts: 1,
};

const row = async (text: string) => (await screen.findByText(text)).closest('li') as HTMLElement;

describe('UnappliedPaymentsView', () => {
  beforeEach(() => {
    vi.mocked(fetchUnappliedPayments).mockReset();
    vi.mocked(refundUnappliedPayment).mockReset();
    vi.mocked(resolveUnappliedPayment).mockReset();
  });

  it('shows a loading state, then each payment with its amount, reason and state', async () => {
    let finish: (items: UnappliedPayment[]) => void = () => undefined;
    vi.mocked(fetchUnappliedPayments).mockReturnValue(new Promise((resolve) => (finish = resolve)));

    render(<UnappliedPaymentsView />);
    expect(screen.getByText('Loading payments to refund…')).toBeTruthy();

    finish([OPEN, REFUNDING]);
    const open = await row('BNB-2026-000001');
    expect(within(open).getByText('₹2,560.50 · Paid after the order was cancelled')).toBeTruthy();
    expect(within(open).getByText('To refund')).toBeTruthy();
    const refunding = await row('No order');
    expect(within(refunding).getByText('Refund sent, waiting for Cashfree')).toBeTruthy();
    expect(within(refunding).queryByRole('button', { name: /Refund/ })).toBeNull();
  });

  it('says so when nothing is waiting', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValue([]);
    render(<UnappliedPaymentsView />);
    expect(await screen.findByText('No payment is waiting to be refunded.')).toBeTruthy();
  });

  it('shows an error with Try again', async () => {
    vi.mocked(fetchUnappliedPayments)
      .mockRejectedValueOnce(new Error('Could not load payments to refund.'))
      .mockResolvedValueOnce([OPEN]);
    render(<UnappliedPaymentsView />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('BNB-2026-000001')).toBeTruthy();
  });

  it('refunds only after a confirmation, then reports it and reloads', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValueOnce([OPEN]).mockResolvedValueOnce([]);
    vi.mocked(refundUnappliedPayment).mockResolvedValue({
      ...OPEN,
      status: 'refunded',
      refundAttempts: 1,
    });
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Refund ₹2,560.50' }));
    expect(refundUnappliedPayment).not.toHaveBeenCalled();
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, refund ₹2,560.50' }));

    expect((await screen.findByRole('status')).textContent).toBe(
      '₹2,560.50 refunded on BNB-2026-000001.',
    );
    expect(refundUnappliedPayment).toHaveBeenCalledWith(OPEN.id);
    await waitFor(() => expect(fetchUnappliedPayments).toHaveBeenCalledTimes(2));
  });

  it('cancelling the confirmation sends nothing', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValue([OPEN]);
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Refund ₹2,560.50' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Cancel' }));

    expect(refundUnappliedPayment).not.toHaveBeenCalled();
    expect(within(card).getByRole('button', { name: 'Refund ₹2,560.50' })).toBeTruthy();
  });

  it('a refund Cashfree refuses shows its reason on the row', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValue([OPEN]);
    vi.mocked(refundUnappliedPayment).mockResolvedValue({
      ...OPEN,
      refundAttempts: 1,
      refundFailure: 'Refund not allowed for this order',
    });
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Refund ₹2,560.50' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, refund ₹2,560.50' }));

    expect((await within(card).findByRole('alert')).textContent).toBe(
      'Refund not allowed for this order',
    );
  });

  it('a server refusal is shown on the row', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValue([OPEN]);
    vi.mocked(refundUnappliedPayment).mockRejectedValue(
      new ApiError(
        409,
        'This payment is already being refunded, has been refunded, or was resolved.',
        'NOT_REFUNDABLE',
      ),
    );
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Refund ₹2,560.50' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, refund ₹2,560.50' }));

    expect((await within(card).findByRole('alert')).textContent).toMatch(/already being refunded/);
  });

  it('resolving needs a note, labelled, and sends it trimmed', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValueOnce([OPEN]).mockResolvedValueOnce([]);
    vi.mocked(resolveUnappliedPayment).mockResolvedValue({ ...OPEN, status: 'resolved' });
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Resolve another way' }));
    const submit = within(card).getByRole('button', { name: 'Resolve' }) as HTMLButtonElement;
    expect(submit).toHaveAccessibleDescription('Write at least 3 characters to resolve.');
    expect(submit.disabled).toBe(true);

    fireEvent.change(within(card).getByLabelText('What was done instead'), {
      target: { value: '  Refunded in the Cashfree dashboard  ' },
    });
    fireEvent.click(submit);

    expect((await screen.findByRole('status')).textContent).toBe('BNB-2026-000001 resolved.');
    expect(resolveUnappliedPayment).toHaveBeenCalledWith(
      OPEN.id,
      'Refunded in the Cashfree dashboard',
    );
  });

  it('moves focus into each step, and back when it is cancelled', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValue([OPEN]);
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Refund ₹2,560.50' }));
    expect(document.activeElement).toBe(
      within(card).getByRole('button', { name: 'Yes, refund ₹2,560.50' }),
    );
    fireEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(
      within(card).getByRole('button', { name: 'Refund ₹2,560.50' }),
    );

    fireEvent.click(within(card).getByRole('button', { name: 'Resolve another way' }));
    expect(document.activeElement).toBe(within(card).getByLabelText('What was done instead'));
  });

  it('a refusal for a payment another admin already closed stays on the page', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValueOnce([OPEN]).mockResolvedValueOnce([]);
    vi.mocked(refundUnappliedPayment).mockRejectedValue(
      new ApiError(
        409,
        'This payment is already being refunded, has been refunded, or was resolved.',
        'NOT_REFUNDABLE',
      ),
    );
    render(<UnappliedPaymentsView />);
    const card = await row('BNB-2026-000001');

    fireEvent.click(within(card).getByRole('button', { name: 'Refund ₹2,560.50' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, refund ₹2,560.50' }));

    expect(await screen.findByText('No payment is waiting to be refunded.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(
      /BNB-2026-000001: This payment is already being refunded/,
    );
  });

  it('Refresh reloads the list, for refunds Cashfree has since settled', async () => {
    vi.mocked(fetchUnappliedPayments).mockResolvedValueOnce([REFUNDING]).mockResolvedValueOnce([]);
    render(<UnappliedPaymentsView />);
    await row('No order');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText('No payment is waiting to be refunded.')).toBeTruthy();
  });
});
