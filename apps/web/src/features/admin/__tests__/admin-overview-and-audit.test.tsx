import { render as bareRender, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../admin.api');

import { fetchAdminOverview, fetchAuditLog, fetchSupportTickets } from '../admin.api';
import { AdminOverview } from '../components/AdminOverview';
import { AuditLogView } from '../components/AuditLogView';
import { SupportQueueView } from '../components/SupportQueueView';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

const OVERVIEW = {
  userCount: 100,
  publishedListings: 24,
  awaitingReview: 5,
  providerCount: 9,
  orderCount: 18,
  revenuePaise: 500000,
  refundedPaise: 100000,
  netRevenuePaise: 400000,
  agentCount: 4,
  outstandingCommissionPoints: 1200,
  pendingKycCount: 3,
  pendingSellerKycCount: 2,
  pendingAgentKycCount: 1,
  pendingProjectsCount: 2,
  openAbuseCount: 3,
  openSupportCount: 4,
  urgentSupportCount: 1,
  openUnappliedPaymentsCount: 2,
  pendingWithdrawalsCount: 1,
  disputedServiceJobsCount: 1,
  sellersMissingCommissionCount: 2,
};

const ordering = vi.hoisted(() => ({ on: true }));
vi.mock('../../../shared/lib/materials-ordering', () => ({
  get MATERIALS_ORDERING() {
    return ordering.on;
  },
}));

describe('AdminOverview, AuditLogView, and SupportQueueView upgrades', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ordering.on = true;
    vi.mocked(fetchAdminOverview).mockResolvedValue(OVERVIEW);
    vi.mocked(fetchAuditLog).mockResolvedValue([
      {
        id: 'a-1',
        action: 'user.blocked',
        subjectType: 'user',
        subjectId: 'u-99',
        actorName: 'Priya Support',
        actorPhone: '+919800000005',
        detail: { reason: 'Spam' },
        createdAt: '2026-08-22T04:26:16.000Z',
      },
    ]);
  });

  it('AdminOverview hides net revenue & audit log from support, shows them to head_admin, and surfaces Needs Attention queues', async () => {
    const { rerender } = render(
      <AdminOverview onNavigateTab={() => undefined} staffRoles={['support']} />,
    );
    expect(await screen.findByTestId('needs-attention-hub')).toBeInTheDocument();
    expect(screen.queryByText(/Order revenue/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Recent Admin Activity')).not.toBeInTheDocument();
    expect(screen.getByText('Support tickets')).toBeInTheDocument();

    rerender(<AdminOverview onNavigateTab={() => undefined} staffRoles={['head_admin']} />);
    expect(await screen.findByText(/Order revenue \(net\)/i)).toBeInTheDocument();
    expect(screen.getByText('Recent Admin Activity')).toBeInTheDocument();
    expect(screen.getAllByText(/2 seller · 1 agent/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Sellers missing commission %')).toBeInTheDocument();
  });

  it('a missing commission rate needs no attention while buyers cannot order', async () => {
    ordering.on = false;
    const STAFF = ['head_admin'] as const;
    const { rerender } = render(<AdminOverview onNavigateTab={() => undefined} staffRoles={STAFF} />);

    expect(await screen.findByTestId('needs-attention-hub')).toBeInTheDocument();
    expect(screen.queryByText('Sellers missing commission %')).not.toBeInTheDocument();

    // The switch is turned on in another tab of the console: no new figures, same page.
    ordering.on = true;
    rerender(<AdminOverview onNavigateTab={() => undefined} staffRoles={STAFF} />);
    expect(screen.getByText('Sellers missing commission %')).toBeInTheDocument();
  });

  it('AuditLogView renders human-readable labels and passes filters to fetchAuditLog', async () => {
    const user = userEvent.setup();
    render(<AuditLogView />);

    expect(await screen.findByText('Marketplace block applied')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter by action'), 'user.');
    await waitFor(() =>
      expect(vi.mocked(fetchAuditLog)).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'user.' }),
      ),
    );
  });

  it('SupportQueueView defaults to Open tickets, supports Urgent/Closed filters, and uses a multiline textarea', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchSupportTickets).mockResolvedValue([
      {
        id: 't-1',
        ticketCode: 'TKT-01',
        name: 'Urgent Buyer',
        email: 'u@example.com',
        phone: '+919800001111',
        accountPhone: null,
        category: 'payment',
        priority: 'urgent',
        message: 'Payment deducted twice',
        status: 'open',
        responseNote: null,
        createdAt: '2026-08-22T04:26:16.000Z',
        respondedAt: null,
      },
      {
        id: 't-2',
        ticketCode: 'TKT-02',
        name: 'Closed Buyer',
        email: 'c@example.com',
        phone: '+919800002222',
        accountPhone: null,
        category: 'general',
        priority: 'standard',
        message: 'Old resolved ticket',
        status: 'closed',
        responseNote: 'Resolved',
        createdAt: '2026-08-20T04:26:16.000Z',
        respondedAt: '2026-08-21T04:26:16.000Z',
      },
    ]);

    render(<SupportQueueView />);
    expect(await screen.findByText('Urgent Buyer')).toBeInTheDocument();
    expect(screen.queryByText('Closed Buyer')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/We refunded the duplicate charge/).tagName).toBe('TEXTAREA');

    await user.click(screen.getByRole('button', { name: 'Closed' }));
    expect(screen.getByText('Closed Buyer')).toBeInTheDocument();
    expect(screen.queryByText('Urgent Buyer')).not.toBeInTheDocument();
  });
});
