import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AdminLedger, LedgerOrder } from '@buybuild/contracts/types';
import { LedgerView } from '../features/admin/components/LedgerView';
import { fetchAdminLedger, refundOrder } from '../features/admin/admin.api';

vi.mock('../features/admin/admin.api', () => ({
  fetchAdminLedger: vi.fn(),
  refundOrder: vi.fn(),
}));

const PAID: LedgerOrder = {
  id: '11111111-1111-4111-8111-111111111111',
  orderCode: 'BB-0001',
  totalPaise: 256000,
  paymentStatus: 'paid',
  gatewayPaymentId: 'pay_1',
  placedAt: '2026-12-01T10:00:00.000Z',
  paidAt: '2026-12-01T10:05:00.000Z',
  refundedPaise: 0,
  refundingPaise: 0,
};

const ledger = (...recentOrders: LedgerOrder[]): AdminLedger => ({
  collectedPaise: 256000,
  collectedThisMonthPaise: 256000,
  awaitingPaymentPaise: 0,
  paidOrderCount: 1,
  unpaidOrderCount: 0,
  contactRevealsThisMonth: 0,
  contactRevealsAllTime: 0,
  membershipRevenuePaise: 0,
  isMembershipOnSale: false,
  refundedPaise: 0,
  recentOrders,
});

const refund = (
  status: 'pending' | 'succeeded' | 'failed',
  failureReason: string | null = null,
) => ({
  refundId: 'rfab12',
  orderCode: 'BB-0001',
  amountPaise: 56000,
  reason: 'One bag short',
  status,
  failureReason,
  createdAt: '2026-12-09T10:00:00.000Z',
  settledAt: status === 'pending' ? null : '2026-12-09T10:00:01.000Z',
});

async function openRefund(amountRupees: string) {
  render(<LedgerView />);
  fireEvent.click(await screen.findByRole('button', { name: 'Refund order BB-0001' }));
  fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: amountRupees } });
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'One bag short' } });
}

describe('refunding an order from the ledger', () => {
  afterEach(() => vi.clearAllMocks());

  it('asks once more before sending, then sends whole paise', async () => {
    vi.mocked(fetchAdminLedger).mockResolvedValue(ledger(PAID));
    vi.mocked(refundOrder).mockResolvedValue(refund('succeeded'));
    await openRefund('560');

    fireEvent.click(screen.getByRole('button', { name: 'Review refund' }));
    expect(refundOrder).not.toHaveBeenCalled();
    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Yes, refund/ }));
    expect(await screen.findByText(/refunded on BB-0001/)).toBeInTheDocument();
    expect(refundOrder).toHaveBeenCalledWith('BB-0001', {
      amountPaise: 56000,
      reason: 'One bag short',
      refundId: expect.stringMatching(/^rf[a-z0-9]{32}$/),
    });
    // The figures are counted again after a refund. The recount is an effect
    // of the render that shows the outcome, so it can land just after it.
    await waitFor(() => expect(fetchAdminLedger).toHaveBeenCalledTimes(2));
  });

  it('sends the same refund id again when the first try fails', async () => {
    vi.mocked(fetchAdminLedger).mockResolvedValue(ledger(PAID));
    vi.mocked(refundOrder)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(refund('succeeded'));
    await openRefund('560');

    fireEvent.click(screen.getByRole('button', { name: 'Review refund' }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, refund/ }));
    expect(await screen.findByText('Network error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review refund' }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, refund/ }));
    expect(await screen.findByText(/refunded on BB-0001/)).toBeInTheDocument();

    const [first, second] = vi.mocked(refundOrder).mock.calls;
    expect(second![1].refundId).toBe(first![1].refundId);
  });

  it('will not offer more than is left to refund', async () => {
    vi.mocked(fetchAdminLedger).mockResolvedValue(
      ledger({ ...PAID, refundedPaise: 200000, refundingPaise: 0 }),
    );
    await openRefund('560.01');

    expect(screen.getByText(/At most ₹560 is left to refund/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review refund' })).toBeDisabled();
  });

  it('says plainly when Cashfree refused, and when it is still processing', async () => {
    vi.mocked(fetchAdminLedger).mockResolvedValue(ledger(PAID));
    vi.mocked(refundOrder).mockResolvedValueOnce(refund('failed', 'Bank refused it'));
    await openRefund('560');
    fireEvent.click(screen.getByRole('button', { name: 'Review refund' }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, refund/ }));
    expect(
      await screen.findByText(/refused the refund on BB-0001: Bank refused it/),
    ).toBeInTheDocument();

    vi.mocked(refundOrder).mockResolvedValueOnce(refund('pending'));
    fireEvent.click(await screen.findByRole('button', { name: 'Refund order BB-0001' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'One bag short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Review refund' }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, refund/ }));
    expect(await screen.findByText(/do not refund again/)).toBeInTheDocument();
  });

  it('offers no refund on an order that was not paid online or is fully refunded', async () => {
    vi.mocked(fetchAdminLedger).mockResolvedValue(
      ledger(
        {
          ...PAID,
          id: '22222222-2222-4222-8222-222222222222',
          orderCode: 'BB-0002',
          paymentStatus: 'unpaid',
          gatewayPaymentId: null,
        },
        { ...PAID, orderCode: 'BB-0003', paymentStatus: 'refunded', refundedPaise: 256000 },
      ),
    );
    render(<LedgerView />);

    expect(await screen.findByText('BB-0002')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refund order/ })).toBeNull();
  });
});
