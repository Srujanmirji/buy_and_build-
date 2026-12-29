import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser, RevenueSheetResponse } from '@buybuild/contracts/types';

import * as api from '../admin.api';
import { PayoutsView } from '../components/PayoutsView';
import { RevenueSheetsView } from '../components/RevenueSheetsView';
import { UsersManager } from '../components/UsersManager';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const USER: AdminUser = {
  id: '11111111-1111-4111-8111-111111111111',
  phone: '+919999900001',
  fullName: 'Test Buyer',
  role: 'buyer',
  staffRoles: [],
  isProtectedHeadAdmin: false,
  city: null,
  isOnboarded: true,
  disabledAt: null,
  blockedAt: null,
  blockedReason: null,
  createdAt: '2026-08-01T00:00:00.000Z',
  listingCount: 0,
  providerCount: 0,
  orderCount: 0,
};

describe('UsersManager', () => {
  it.each([
    ['Staff', { q: '', role: 'staff' }],
    ['Blocked accounts', { q: '', status: 'blocked' }],
    ['Disabled accounts', { q: '', status: 'disabled' }],
    ['Buyers', { q: '', role: 'buyer' }],
  ])('asks the server for "%s" and shows what it returns', async (label, expected) => {
    // An active buyer on every answer: a client-side filter would hide it.
    const fetchUsers = vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue([USER]);
    render(<UsersManager />, { wrapper: MemoryRouter });
    await screen.findByText('Test Buyer');

    await userEvent.click(screen.getByRole('button', { name: label }));

    await waitFor(() => expect(fetchUsers).toHaveBeenLastCalledWith(expected));
    expect(screen.getByText('Test Buyer')).toBeInTheDocument();
  });

  it('keeps the block form and the typed reason when the block is refused', async () => {
    vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue([USER]);
    vi.spyOn(api, 'setUserBlocked').mockRejectedValue(new Error('Try again.'));
    render(<UsersManager />, { wrapper: MemoryRouter });

    await userEvent.click(await screen.findByRole('button', { name: 'Block' }));
    await userEvent.type(screen.getByLabelText(/Block reason/), 'Spam listings');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm block' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Try again.');
    expect(screen.getByLabelText(/Block reason/)).toHaveValue('Spam listings');
  });

  it('closes the block form once the block is saved', async () => {
    vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue([USER]);
    vi.spyOn(api, 'setUserBlocked').mockResolvedValue({
      id: USER.id,
      blockedAt: '2026-09-01T00:00:00.000Z',
      blockedReason: 'Spam listings',
    });
    render(<UsersManager />, { wrapper: MemoryRouter });

    await userEvent.click(await screen.findByRole('button', { name: 'Block' }));
    await userEvent.type(screen.getByLabelText(/Block reason/), 'Spam listings');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm block' }));

    await waitFor(() => expect(screen.queryByLabelText(/Block reason/)).not.toBeInTheDocument());
  });

  it('keeps the role editor open when saving roles is refused', async () => {
    vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue([USER]);
    vi.spyOn(api, 'setUserStaffRoles').mockRejectedValue(new Error('Only an owner can do that.'));
    render(<UsersManager />, { wrapper: MemoryRouter });

    await userEvent.click(await screen.findByRole('button', { name: 'Staff roles' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save roles' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Only an owner can do that.');
    expect(screen.getByRole('button', { name: 'Save roles' })).toBeInTheDocument();
  });
});

const figures = {
  paidOrders: 1,
  refundCount: 1,
  subtotalPaise: 100000,
  gstCollectedPaise: 18000,
  deliveryCollectedPaise: 0,
  grossCollectedPaise: 118000,
  refundedPaise: 261000,
  netCollectedPaise: -143000,
  firstPartyGrossPaise: 118000,
  firstPartySubtotalPaise: 100000,
  firstPartyRefundedExGstPaise: 0,
  sellerShareNetPaise: 0,
  grossCommissionPaise: 0,
  refundedCommissionPaise: 0,
  netCommissionPaise: 0,
  membershipRevenuePaise: 0,
  netPlatformRevenuePaise: 100000,
  sellerPayoutsSentPaise: 0,
  referralEarnedPaise: 0,
  referralPaidOutPaise: 0,
};

const SHEET: RevenueSheetResponse = {
  granularity: 'monthly',
  fiscalMode: 'indian_fy',
  timezone: 'Asia/Kolkata',
  from: '2026-04-01',
  to: '2027-03-31',
  unappliedHeldPaise: 0,
  totals: figures,
  gstSlabs: [],
  rows: [
    {
      ...figures,
      periodKey: '2026-04',
      periodLabel: 'Apr 2026',
      startDate: '2026-04-01',
      endDate: '2026-04-30',
    },
  ],
};

describe('RevenueSheetsView', () => {
  let location = '';
  function Location() {
    location = useLocation().search;
    return null;
  }
  const show = (url = '/admin?tab=revenue') =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <RevenueSheetsView />
        <Location />
      </MemoryRouter>,
    );

  let fetchSheet: ReturnType<typeof vi.fn<typeof api.fetchRevenueSheet>>;
  beforeEach(() => {
    fetchSheet = vi.fn<typeof api.fetchRevenueSheet>().mockResolvedValue(SHEET);
    vi.spyOn(api, 'fetchRevenueSheet').mockImplementation(fetchSheet);
  });

  it('takes its filters from the URL', async () => {
    show('/admin?tab=revenue&granularity=weekly&fy=calendar&from=2026-05-04&to=2026-06-28');

    await waitFor(() =>
      expect(fetchSheet).toHaveBeenCalledWith({
        granularity: 'weekly',
        fiscalMode: 'calendar',
        from: '2026-05-04',
        to: '2026-06-28',
      }),
    );
  });

  it('falls back to the defaults for a URL nobody could have produced', async () => {
    show('/admin?tab=revenue&granularity=hourly&fy=lunar&from=soon&to=later');

    await waitFor(() => expect(fetchSheet).toHaveBeenCalled());
    expect(fetchSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        granularity: 'monthly',
        fiscalMode: 'indian_fy',
        from: expect.stringMatching(/^\d{4}-04-01$/),
        to: expect.stringMatching(/^\d{4}-03-31$/),
      }),
    );
  });

  it('writes a filter change to the URL, keeping the tab', async () => {
    show();
    await screen.findByText('Apr 2026');

    await userEvent.click(screen.getByRole('button', { name: 'Calendar Year' }));

    await waitFor(() => expect(location).toContain('fy=calendar'));
    expect(location).toContain('tab=revenue');
  });

  it('formats money with the shared formatter', async () => {
    show();
    await screen.findByText('Apr 2026');

    expect(screen.getAllByText('-₹1,430').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\.00/)).not.toBeInTheDocument();
  });

  it('shows loading, and none of the old figures, while new filters are fetched', async () => {
    show();
    await screen.findByText('Apr 2026');

    fetchSheet.mockReturnValue(new Promise(() => {}));
    await userEvent.click(screen.getByRole('tab', { name: 'Daily' }));

    expect(await screen.findByText(/Loading IST revenue sheet/)).toBeInTheDocument();
    expect(screen.queryByText('Apr 2026')).not.toBeInTheDocument();
  });

  it('does not leave the old figures under an error', async () => {
    show();
    await screen.findByText('Apr 2026');

    fetchSheet.mockRejectedValue(new Error('Could not load revenue sheet.'));
    await userEvent.click(screen.getByRole('tab', { name: 'Daily' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load revenue sheet.');
    expect(screen.queryByText('Apr 2026')).not.toBeInTheDocument();
  });

  it('shows the server’s reason when an export is refused, and downloads nothing', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'about:blank',
            title: 'Bad Request',
            status: 400,
            code: 'INVALID_QUERY',
            detail: 'The order register covers at most 366 days.',
          }),
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    show();
    await screen.findByText('Apr 2026');

    await userEvent.click(screen.getByRole('button', { name: /Export Order & GST Register CSV/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('at most 366 days');
    expect(click).not.toHaveBeenCalled();
  });

  it('downloads the file as a blob when the export succeeds', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const createObjectURL = vi.fn(() => 'blob:summary');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const fetchCsv = vi.fn().mockResolvedValue(new Response('a,b\n'));
    vi.stubGlobal('fetch', fetchCsv);
    show();
    await screen.findByText('Apr 2026');

    await userEvent.click(screen.getByRole('button', { name: /Export Period Summary CSV/ }));

    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(fetchCsv).toHaveBeenCalledWith(
      expect.stringContaining('kind=summary'),
      expect.objectContaining({ credentials: 'include' }),
    );
  });
});

describe('PayoutsView history', () => {
  const show = () => {
    vi.spyOn(api, 'fetchPayoutSettings').mockResolvedValue({ holdDays: 3 });
    vi.spyOn(api, 'fetchSellerBalances').mockResolvedValue([]);
    vi.spyOn(api, 'fetchPayoutsDue').mockResolvedValue({
      items: [],
      total: 0,
      owedBackPaise: null,
      page: 1,
      limit: 200,
    });
    render(
      <MemoryRouter initialEntries={['/admin?tab=payouts']}>
        <PayoutsView />
      </MemoryRouter>,
    );
  };

  it('shows loading until the history arrives', async () => {
    vi.spyOn(api, 'fetchPayoutHistory').mockReturnValue(new Promise(() => {}));
    show();

    expect(await screen.findByText('Loading payout history…')).toBeInTheDocument();
  });

  it('says so when nothing has been recorded', async () => {
    vi.spyOn(api, 'fetchPayoutHistory').mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 25,
    });
    show();

    expect(await screen.findByText('No payouts have been recorded yet.')).toBeInTheDocument();
  });

  it('shows the failure and reads again on Retry', async () => {
    const history = vi
      .spyOn(api, 'fetchPayoutHistory')
      .mockRejectedValueOnce(new Error('Could not load payout history.'))
      .mockResolvedValue({ items: [], total: 0, page: 1, limit: 25 });
    show();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load payout history.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('No payouts have been recorded yet.')).toBeInTheDocument();
    expect(history).toHaveBeenCalledTimes(2);
  });
});
