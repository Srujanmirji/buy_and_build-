import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LedgerView } from '../components/LedgerView';
import { fetchAdminLedger } from '../admin.api';

vi.mock('../admin.api', () => ({ fetchAdminLedger: vi.fn(), refundOrder: vi.fn() }));

// jsdom lays nothing out: `relative` is what stops the hidden column heading widening the page.
test('the orders table scrolls inside its own named box that the keyboard can reach', async () => {
  vi.mocked(fetchAdminLedger).mockResolvedValue({
    collectedPaise: 0,
    collectedThisMonthPaise: 0,
    awaitingPaymentPaise: 0,
    refundedPaise: 0,
    membershipRevenuePaise: 0,
    isMembershipOnSale: false,
    paidOrderCount: 0,
    unpaidOrderCount: 1,
    contactRevealsThisMonth: 0,
    contactRevealsAllTime: 0,
    recentOrders: [
      {
        id: 'o-1',
        orderCode: 'BNB-ORD-1',
        totalPaise: 100,
        paymentStatus: 'unpaid',
        gatewayPaymentId: null,
        refundedPaise: 0,
        refundingPaise: 0,
        placedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
  } as never);

  render(<LedgerView />);

  const box = await screen.findByRole('region', { name: 'Recent orders table' });
  expect(box).toHaveClass('relative', 'overflow-x-auto');
  expect(box).toHaveAttribute('tabindex', '0');
});
