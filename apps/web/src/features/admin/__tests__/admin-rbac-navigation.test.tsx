import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { clearSession, setSession } from '../../../shared/stores/session.store';
import { AdminPage } from '../routes/AdminPage';
import { fetchAdminOverview } from '../admin.api';

vi.mock('../admin.api', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return Object.fromEntries(
    Object.keys(real).map((name) => [name, vi.fn(() => new Promise(() => {}))]),
  );
});

const FULL_OVERVIEW = {
  userCount: 50,
  publishedListings: 12,
  awaitingReview: 3,
  providerCount: 4,
  orderCount: 10,
  revenuePaise: 500000,
  refundedPaise: 50000,
  netRevenuePaise: 450000,
  agentCount: 5,
  outstandingCommissionPoints: 800,
  pendingKycCount: 4,
  pendingSellerKycCount: 2,
  pendingAgentKycCount: 2,
  pendingProjectsCount: 1,
  openAbuseCount: 2,
  openSupportCount: 5,
  urgentSupportCount: 1,
  openUnappliedPaymentsCount: 3,
  pendingWithdrawalsCount: 2,
  disputedServiceJobsCount: 1,
  providersToCheckCount: 4,
  sellersMissingCommissionCount: 2,
};

function renderWithRoles(staffRoles: readonly ('head_admin' | 'finance' | 'moderator' | 'verifier' | 'catalogue_ops' | 'support')[], path = '/admin') {
  setSession(
    { id: 'staff-1', name: 'Staff User', phone: '+919800000001', isOnboarded: true },
    'admin',
    staffRoles,
  );
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminPage />
    </MemoryRouter>,
  );
}

describe('AdminPage role-filtered grouped navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    clearSession();
    vi.mocked(fetchAdminOverview).mockResolvedValue(FULL_OVERVIEW);
  });

  it('finance sees Revenue Sheets, Ledger, Payouts, Sellers, Products — never KYC, Audit Log, or Premium', async () => {
    renderWithRoles(['finance']);
    const nav = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));

    expect(nav.getByRole('button', { name: /Dashboard/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Revenue Sheets/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Ledger/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Seller payouts/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Sellers/ })).toBeInTheDocument();

    expect(nav.queryByRole('button', { name: /KYC/ })).not.toBeInTheDocument();
    expect(nav.queryByRole('button', { name: /Audit Log/ })).not.toBeInTheDocument();
    expect(nav.queryByRole('button', { name: /Premium/ })).not.toBeInTheDocument();
    expect(nav.queryByRole('button', { name: /Users/ })).not.toBeInTheDocument();
  });

  it('multi-role verifier + moderator sees union of both queues and falls back if URL asks for revenue', () => {
    renderWithRoles(['verifier', 'moderator'], '/admin?tab=revenue');
    const nav = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));

    expect(nav.getByRole('button', { name: /KYC/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Listings/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Abuse Queue/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Service operations/ })).toBeInTheDocument();
    expect(nav.queryByRole('button', { name: /Revenue Sheets/ })).not.toBeInTheDocument();

    // Unauthorized ?tab=revenue falls back to Dashboard overview
    expect(screen.getByTestId('admin-overview')).toBeInTheDocument();
    expect(screen.queryByTestId('revenue-sheets-view')).not.toBeInTheDocument();
  });

  it('shows live queue count badges across all urgent queues for head_admin', async () => {
    renderWithRoles(['head_admin']);
    const nav = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));

    expect(await nav.findByRole('button', { name: /KYC\s*4/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Listings\s*4/ })).toBeInTheDocument(); // 3 listings + 1 project
    expect(nav.getByRole('button', { name: /Abuse Queue\s*2/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Support\s*5/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Payments to refund\s*3/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Referrals\s*2/ })).toBeInTheDocument();
    expect(nav.getByRole('button', { name: /Service operations\s*5/ })).toBeInTheDocument();
  });

  it('counts again when staff change tab, so a cleared queue loses its badge', async () => {
    renderWithRoles(['head_admin']);
    const nav = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));
    expect(await nav.findByRole('button', { name: /Abuse Queue\s*2/ })).toBeInTheDocument();

    vi.mocked(fetchAdminOverview).mockResolvedValue({ ...FULL_OVERVIEW, openAbuseCount: 0 });
    fireEvent.click(nav.getByRole('button', { name: /Brands/ }));

    expect(await nav.findByRole('button', { name: /^Abuse Queue$/ })).toBeInTheDocument();
  });

  it('gives a moderator the Service operations tab, where businesses are reviewed', () => {
    renderWithRoles(['moderator']);
    const nav = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));
    expect(nav.getByRole('button', { name: /Service operations/ })).toBeInTheDocument();
  });

  it('counts businesses to check only for staff who can check them', async () => {
    renderWithRoles(['support']);
    const nav = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));
    expect(await nav.findByRole('button', { name: /Service operations\s*1$/ })).toBeInTheDocument();
    expect(screen.queryByText('Service businesses to check')).not.toBeInTheDocument();
  });

  it.each(['moderator', 'verifier'] as const)('puts businesses to check in front of a %s', async (role) => {
    renderWithRoles([role]);
    expect(await screen.findByRole('button', { name: /Service businesses to check.*4$/ })).toBeInTheDocument();
  });

  it.each([
    ['support', false],
    ['moderator', true],
  ] as const)('Find a listing, for %s, offers Take down: %s', (role, mayTakeDown) => {
    renderWithRoles([role], '/admin?tab=listings');
    expect(screen.queryByText(/Only a moderator can take a listing down/) === null).toBe(mayTakeDown);
  });
});
