import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { ReportedListingSummary, SellerApplicationReview, SupportTicket } from '@buybuild/contracts/types';
import * as listings from '../../../shared/api/listings.api';
import * as projects from '../../../shared/api/projects.api';
import * as reports from '../../../shared/api/reports.api';
import * as admin from '../admin.api';
import { AdminPage } from '../routes/AdminPage';

vi.mock('../admin.api', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return Object.fromEntries(
    Object.keys(real).map((name) => [name, vi.fn(() => new Promise(() => {}))]),
  );
});

/** The menu's counts are what is still waiting, so a decision has to change them. */
const COUNTS = {
  userCount: 0,
  publishedListings: 0,
  awaitingReview: 0,
  providerCount: 0,
  orderCount: 0,
  revenuePaise: 0,
  agentCount: 0,
  outstandingCommissionPoints: 0,
  pendingKycCount: 0,
};

const TICKET: SupportTicket = {
  id: 't-1',
  ticketCode: 'TKT-1',
  category: 'General Query',
  priority: 'normal',
  status: 'open',
  name: 'Asha',
  email: 'asha@example.com',
  phone: null,
  accountPhone: null,
  message: 'Hello',
  responseNote: null,
  createdAt: '2026-12-01T10:00:00.000Z',
} as SupportTicket;

const APPLICATION = {
  id: 'seller-1',
  referenceNumber: 'BNB-SELLER-2026-1',
  status: 'submitted',
  sellerTypes: ['materials'],
  businessName: 'Dharwad Traders',
  applicantPhone: '+919845012345',
  submittedAt: null,
} as unknown as SellerApplicationReview;

const REPORTED: ReportedListingSummary = {
  listingId: '3f1c1d6e-1111-4a4a-9b9b-000000000001',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK near Vidyanagar',
  isHidden: false,
  openReports: 1,
  reasons: { listed_by_broker: 1, sold_or_rented: 0, wrong_info: 0, not_genuine: 0, abusive: 0 },
  notes: [],
  firstReportedAt: '2026-10-15T10:00:00.000Z',
};

const renderTab = (tab: string) =>
  render(
    <MemoryRouter initialEntries={[`/admin?tab=${tab}`]}>
      <AdminPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([]);
  vi.spyOn(reports, 'fetchReportedSubjects').mockResolvedValue([]);
});

test('answering the last support ticket clears the Support count', async () => {
  vi.mocked(admin.fetchAdminOverview)
    .mockResolvedValueOnce({ ...COUNTS, openSupportCount: 1 })
    .mockResolvedValue(COUNTS);
  vi.mocked(admin.fetchSupportTickets).mockResolvedValueOnce([TICKET]).mockResolvedValue([]);
  vi.mocked(admin.respondToTicket).mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderTab('support');
  expect(await screen.findByRole('option', { name: 'Support (1)' })).toBeInTheDocument();

  await user.type(await screen.findByLabelText(/What you told them/), 'Called and explained');
  await user.click(screen.getByRole('button', { name: 'Mark answered' }));

  expect(await screen.findByRole('option', { name: 'Support' })).toBeInTheDocument();
});

test('approving the last application clears the KYC count', async () => {
  vi.mocked(admin.fetchAdminOverview)
    .mockResolvedValueOnce({ ...COUNTS, pendingKycCount: 1 })
    .mockResolvedValue(COUNTS);
  vi.mocked(admin.fetchSellerApplications).mockResolvedValueOnce([APPLICATION]).mockResolvedValue([]);
  vi.mocked(admin.fetchAgentApplications).mockResolvedValue([]);
  vi.mocked(admin.fetchApplicationDocuments).mockResolvedValue([]);
  vi.mocked(admin.reviewSellerApplication).mockResolvedValue(APPLICATION as never);
  const user = userEvent.setup();
  renderTab('kyc');
  expect(await screen.findByRole('option', { name: 'KYC (1)' })).toBeInTheDocument();

  const card = (await screen.findByText('Dharwad Traders')).closest('li')!;
  await user.click(within(card).getByRole('button', { name: 'Approve' }));

  expect(await screen.findByRole('option', { name: 'KYC' })).toBeInTheDocument();
});

test('dismissing the last report clears the abuse count', async () => {
  vi.mocked(admin.fetchAdminOverview)
    .mockResolvedValueOnce({ ...COUNTS, openAbuseCount: 1 })
    .mockResolvedValue(COUNTS);
  vi.spyOn(listings, 'fetchReportedListings').mockResolvedValue([REPORTED]);
  vi.spyOn(listings, 'resolveListingReports').mockResolvedValue({
    listingCode: REPORTED.listingCode,
    status: 'published',
    reportsClosed: 1,
  });
  const user = userEvent.setup();
  renderTab('abuse');
  const option = await screen.findByRole('option', { name: /\(1\)$/ });

  await user.click(await screen.findByRole('button', { name: 'Dismiss' }));

  await vi.waitFor(() => expect(option).not.toHaveTextContent('(1)'));
});
