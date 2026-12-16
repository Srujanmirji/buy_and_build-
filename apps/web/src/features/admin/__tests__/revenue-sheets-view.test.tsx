import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RevenueSheetResponse } from '@buybuild/contracts/types';

vi.mock('../admin.api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../admin.api')>();
  return {
    ...real,
    fetchRevenueSheet: vi.fn(),
  };
});

import { fetchRevenueSheet } from '../admin.api';
import { RevenueSheetsView } from '../components/RevenueSheetsView';

const SAMPLE_SHEET: RevenueSheetResponse = {
  granularity: 'monthly',
  fiscalMode: 'indian_fy',
  timezone: 'Asia/Kolkata',
  from: '2026-04-01',
  to: '2027-03-31',
  unappliedHeldPaise: 50000,
  totals: {
    paidOrders: 2,
    refundCount: 1,
    subtotalPaise: 1100000,
    gstCollectedPaise: 298000,
    deliveryCollectedPaise: 25000,
    grossCollectedPaise: 1423000,
    refundedPaise: 261000,
    netCollectedPaise: 1162000,
    firstPartyGrossPaise: 118000,
    firstPartySubtotalPaise: 100000,
    firstPartyRefundedExGstPaise: 0,
    sellerShareNetPaise: 1024000,
    grossCommissionPaise: 25000,
    refundedCommissionPaise: 5000,
    netCommissionPaise: 20000,
    membershipRevenuePaise: 0,
    netPlatformRevenuePaise: 145000,
    sellerPayoutsSentPaise: 1024000,
    referralEarnedPaise: 40000,
    referralPaidOutPaise: 40000,
  },
  gstSlabs: [
    { gstRateBp: 1800, taxablePaise: 100000, gstPaise: 18000 },
    { gstRateBp: 2800, taxablePaise: 1000000, gstPaise: 280000 },
  ],
  rows: [
    {
      periodKey: '2026-04',
      periodLabel: 'Apr 2026',
      startDate: '2026-04-01',
      endDate: '2026-04-30',
      paidOrders: 2,
      refundCount: 0,
      subtotalPaise: 1100000,
      gstCollectedPaise: 298000,
      deliveryCollectedPaise: 25000,
      grossCollectedPaise: 1423000,
      refundedPaise: 0,
      netCollectedPaise: 1423000,
      firstPartyGrossPaise: 118000,
      firstPartySubtotalPaise: 100000,
      firstPartyRefundedExGstPaise: 0,
      sellerShareNetPaise: 1280000,
      grossCommissionPaise: 25000,
      refundedCommissionPaise: 0,
      netCommissionPaise: 25000,
      membershipRevenuePaise: 0,
      netPlatformRevenuePaise: 150000,
      sellerPayoutsSentPaise: 1024000,
      referralEarnedPaise: 40000,
      referralPaidOutPaise: 40000,
    },
    {
      periodKey: '2026-05',
      periodLabel: 'May 2026',
      startDate: '2026-05-01',
      endDate: '2026-05-31',
      paidOrders: 0,
      refundCount: 1,
      subtotalPaise: 0,
      gstCollectedPaise: 0,
      deliveryCollectedPaise: 0,
      grossCollectedPaise: 0,
      refundedPaise: 261000,
      netCollectedPaise: -261000,
      firstPartyGrossPaise: 0,
      firstPartySubtotalPaise: 0,
      firstPartyRefundedExGstPaise: 0,
      sellerShareNetPaise: -256000,
      grossCommissionPaise: 0,
      refundedCommissionPaise: 5000,
      netCommissionPaise: -5000,
      membershipRevenuePaise: 0,
      netPlatformRevenuePaise: -5000,
      sellerPayoutsSentPaise: 0,
      referralEarnedPaise: 0,
      referralPaidOutPaise: 0,
    },
  ],
};

describe('RevenueSheetsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchRevenueSheet).mockResolvedValue(SAMPLE_SHEET);
  });

  it('renders KPIs, GST slabs, negative refund period, unapplied notice, and CSV export links', async () => {
    render(<RevenueSheetsView />);

    expect(await screen.findByText('Apr 2026')).toBeInTheDocument();
    expect(screen.getByText('May 2026')).toBeInTheDocument();
    expect(screen.getByText('-₹2,610.00')).toBeInTheDocument();
    expect(screen.getByText('28% GST')).toBeInTheDocument();
    expect(screen.getByText('18% GST')).toBeInTheDocument();
    expect(screen.getByText(/Open unapplied Cashfree payments/i)).toBeInTheDocument();

    const summaryLink = screen.getByRole('link', { name: /Export Period Summary CSV/i });
    const registerLink = screen.getByRole('link', { name: /Export Order & GST Register CSV/i });
    expect(summaryLink.getAttribute('href')).toContain('kind=summary');
    expect(registerLink.getAttribute('href')).toContain('kind=orders');
  });

  it('switches granularity and fiscal year mode and re-fetches from the server', async () => {
    const user = userEvent.setup();
    render(<RevenueSheetsView />);
    await screen.findByText('Apr 2026');

    await user.click(screen.getByRole('tab', { name: 'Daily' }));
    await waitFor(() =>
      expect(vi.mocked(fetchRevenueSheet)).toHaveBeenCalledWith(
        expect.objectContaining({ granularity: 'daily', fiscalMode: 'indian_fy' }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Calendar Year' }));
    await waitFor(() =>
      expect(vi.mocked(fetchRevenueSheet)).toHaveBeenCalledWith(
        expect.objectContaining({ granularity: 'daily', fiscalMode: 'calendar' }),
      ),
    );
  });
});
