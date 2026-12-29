import { describe, expect, test, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ReportListing } from '../features/properties/components/ReportListing';
import { ReportedListingsQueue } from '../features/admin/components/ReportedListingsQueue';
import { clearSession } from '../shared/stores/session.store';
import { signInAsBuyer } from './sessionTestUtils';

/**
 * Reporting a listing, and the admin's view of reports. The threshold and
 * the hiding are server rules, tested against the database; these check the
 * screens say and send the right things.
 */
vi.mock('../shared/api/listings.api', () => ({
  reportListing: vi.fn(),
  fetchReportedListings: vi.fn(),
  resolveListingReports: vi.fn(),
}));

const client = () => import('../shared/api/listings.api');

async function openReport(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Report or block' }));
  await user.click(screen.getByRole('button', { name: 'Report this listing' }));
}

function renderReport() {
  render(
    <MemoryRouter>
      <ReportListing listingCode="PROP-2026-000001" />
    </MemoryRouter>,
  );
}

describe('reporting a listing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearSession();
  });

  test('signed out, it offers sign-in and comes back to the report', () => {
    renderReport();

    const link = screen.getByRole('link', { name: 'Sign in to report or block' });
    expect(link).toHaveAttribute(
      'href',
      `/auth?redirect=${encodeURIComponent('/properties/PROP-2026-000001#report')}`,
    );
  });

  test('a reason is required before anything is sent', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    renderReport();

    await openReport(user);
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Choose what is wrong');
    expect((await client()).reportListing).not.toHaveBeenCalled();
  });

  test('the chosen reason and a trimmed note are sent, and the buyer is thanked', async () => {
    signInAsBuyer();
    const { reportListing } = await client();
    vi.mocked(reportListing).mockResolvedValue({ status: 'received' });
    const user = userEvent.setup();
    renderReport();

    await openReport(user);
    await user.click(screen.getByRole('radio', { name: /Listed by a broker/ }));
    await user.type(screen.getByLabelText(/Anything our team should know/), '  Asked for brokerage  ');
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(reportListing).toHaveBeenCalledWith('PROP-2026-000001', {
      reason: 'listed_by_broker',
      note: 'Asked for brokerage',
    });
    expect(await screen.findByRole('status')).toHaveTextContent('our team will check');
  });

  test.each([
    ['Fake or fraud', 'not_genuine'],
    ['Abusive or spam', 'abusive'],
  ])('“%s” is sent as %s', async (label, reason) => {
    signInAsBuyer();
    const { reportListing } = await client();
    vi.mocked(reportListing).mockResolvedValue({ status: 'received' });
    const user = userEvent.setup();
    renderReport();

    await openReport(user);
    await user.click(screen.getByRole('radio', { name: new RegExp(label) }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(reportListing).toHaveBeenCalledWith('PROP-2026-000001', { reason });
  });

  test('no note sends no note', async () => {
    signInAsBuyer();
    const { reportListing } = await client();
    vi.mocked(reportListing).mockResolvedValue({ status: 'received' });
    const user = userEvent.setup();
    renderReport();

    await openReport(user);
    await user.click(screen.getByRole('radio', { name: /Already sold or rented/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(reportListing).toHaveBeenCalledWith('PROP-2026-000001', { reason: 'sold_or_rented' });
  });

  test('a repeat report is acknowledged, not treated as an error', async () => {
    signInAsBuyer();
    const { reportListing } = await client();
    vi.mocked(reportListing).mockResolvedValue({ status: 'already_reported' });
    const user = userEvent.setup();
    renderReport();

    await openReport(user);
    await user.click(screen.getByRole('radio', { name: /Wrong details/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(await screen.findByRole('status')).toHaveTextContent('already reported');
  });

  test('a server refusal is shown, and the form stays open to try again', async () => {
    signInAsBuyer();
    const { reportListing } = await client();
    vi.mocked(reportListing).mockRejectedValue(new Error('You cannot report your own listing'));
    const user = userEvent.setup();
    renderReport();

    await openReport(user);
    await user.click(screen.getByRole('radio', { name: /Wrong details/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('own listing');
    expect(screen.getByRole('button', { name: 'Send report' })).toBeEnabled();
  });
});

const REPORTED = {
  listingId: '3f1c1d6e-1111-4a4a-9b9b-000000000001',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK near Vidyanagar',
  isHidden: true,
  openReports: 3,
  reasons: { listed_by_broker: 2, sold_or_rented: 0, wrong_info: 1, not_genuine: 0, abusive: 0 },
  notes: ['Asked for brokerage'],
  firstReportedAt: '2026-10-15T10:00:00.000Z',
};

describe('the admin view of reports', () => {
  beforeEach(() => vi.clearAllMocks());

  test('shows how many, why, the notes, and whether it is hidden — never who', async () => {
    const { fetchReportedListings } = await client();
    vi.mocked(fetchReportedListings).mockResolvedValue([REPORTED]);
    render(<ReportedListingsQueue />);

    const row = (await screen.findByText('2 BHK near Vidyanagar')).closest('li') as HTMLElement;
    expect(within(row).getByText('Hidden')).toBeInTheDocument();
    expect(within(row).getByText('3 reports')).toBeInTheDocument();
    expect(within(row).getByText('Listed by a broker: 2')).toBeInTheDocument();
    expect(within(row).getByText('Wrong details: 1')).toBeInTheDocument();
    expect(within(row).queryByText(/Sold or rented/)).not.toBeInTheDocument();
    expect(within(row).getByText('“Asked for brokerage”')).toBeInTheDocument();
  });

  test('shows what is being judged, and how to reach the listing and its owner', async () => {
    const { fetchReportedListings } = await client();
    const details = {
      id: REPORTED.listingId,
      listingCode: REPORTED.listingCode,
      title: REPORTED.title,
      purpose: 'rent' as const,
      propertyType: 'apartment' as const,
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      isAvailable: true,
      isVerified: false,
      publishedAt: null,
      description: 'Quiet lane, no brokerage.',
      monthlyRentPaise: 15_000_00,
    };
    const photo = { id: 'p1', url: '/v1/listings/photos/p1', isCover: true, kind: 'photo' as const, tag: null };
    vi.mocked(fetchReportedListings).mockResolvedValue([
      { ...REPORTED, details, photos: [photo], video: null, voiceOver: null },
      { ...REPORTED, listingId: 'live', listingCode: 'PROP-2026-000002', title: 'Live one', isHidden: false, details, photos: [] },
    ]);
    render(<ReportedListingsQueue />);

    const hidden = (await screen.findByText('2 BHK near Vidyanagar')).closest('li') as HTMLElement;
    expect(within(hidden).getByText('Quiet lane, no brokerage.')).toBeInTheDocument();
    expect(within(hidden).getByText(/₹15,000/)).toBeInTheDocument();
    expect(within(hidden).getByRole('img', { name: /Photo 1 of 1/ })).toBeInTheDocument();
    // Hidden from the public: a link to its page would only be a dead end.
    expect(within(hidden).queryByRole('link', { name: /Open public page/ })).not.toBeInTheDocument();
    expect(within(hidden).getByRole('link', { name: /Owner and status/ })).toHaveAttribute(
      'href',
      `?tab=listings&q=${REPORTED.listingCode}`,
    );

    const live = screen.getByText('Live one').closest('li') as HTMLElement;
    expect(within(live).getByRole('link', { name: /Open public page/ })).toHaveAttribute(
      'href',
      '/properties/PROP-2026-000002',
    );
  });

  test('names the fraud and abuse reasons', async () => {
    const { fetchReportedListings } = await client();
    vi.mocked(fetchReportedListings).mockResolvedValue([
      { ...REPORTED, reasons: { ...REPORTED.reasons, not_genuine: 2, abusive: 1 } },
    ]);
    render(<ReportedListingsQueue />);

    expect(await screen.findByText('Fake or fraud: 2')).toBeInTheDocument();
    expect(screen.getByText('Abusive or spam: 1')).toBeInTheDocument();
  });

  test('dismissing a hidden listing restores it and leaves the list', async () => {
    const { fetchReportedListings, resolveListingReports } = await client();
    vi.mocked(fetchReportedListings).mockResolvedValueOnce([REPORTED]).mockResolvedValue([]);
    vi.mocked(resolveListingReports).mockResolvedValue({
      listingCode: REPORTED.listingCode,
      status: 'published',
      reportsClosed: 3,
    });
    const user = userEvent.setup();
    render(<ReportedListingsQueue />);

    await user.click(await screen.findByRole('button', { name: 'Dismiss & restore' }));

    expect(resolveListingReports).toHaveBeenCalledWith(REPORTED.listingId, {
      decision: 'dismiss',
      reviewerFeedback: undefined,
    });
    await waitFor(() => expect(screen.queryByText('2 BHK near Vidyanagar')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('back in search');
  });

  test('taking down asks for the reason in a dialog, keeps one that is too short, and moves focus to the result', async () => {
    const { fetchReportedListings, resolveListingReports } = await client();
    vi.mocked(fetchReportedListings).mockResolvedValueOnce([REPORTED]).mockResolvedValue([]);
    vi.mocked(resolveListingReports).mockResolvedValue({
      listingCode: REPORTED.listingCode,
      status: 'rejected',
      reportsClosed: 3,
    });
    const user = userEvent.setup();
    render(<ReportedListingsQueue />);
    await user.click(await screen.findByRole('button', { name: 'Take down' }));

    const dialog = screen.getByRole('dialog', { name: 'Take down PROP-2026-000001' });
    const reason = within(dialog).getByLabelText('Reason the poster will see');
    await user.type(reason, 'short');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Write at least 10 characters.');
    expect(reason).toHaveValue('short');
    expect(resolveListingReports).not.toHaveBeenCalled();

    await user.clear(reason);
    await user.type(reason, 'Let through an agent');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));
    expect(resolveListingReports).toHaveBeenCalledWith(REPORTED.listingId, {
      decision: 'take_down',
      reviewerFeedback: 'Let through an agent',
    });
    expect(await screen.findByRole('status')).toHaveTextContent('PROP-2026-000001 taken down');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
  });

  test('a refused take-down stays in the dialog with the reason still there', async () => {
    const { fetchReportedListings, resolveListingReports } = await client();
    vi.mocked(fetchReportedListings).mockResolvedValue([REPORTED]);
    vi.mocked(resolveListingReports).mockRejectedValue(new Error('That listing has no open reports'));
    const user = userEvent.setup();
    render(<ReportedListingsQueue />);
    await user.click(await screen.findByRole('button', { name: 'Take down' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Let through an agent');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('no open reports');
    expect(within(dialog).getByRole('textbox')).toHaveValue('Let through an agent');
  });

  test('nothing reported says so', async () => {
    const { fetchReportedListings } = await client();
    vi.mocked(fetchReportedListings).mockResolvedValue([]);
    render(<ReportedListingsQueue />);

    expect(await screen.findByText('Nothing reported.')).toBeInTheDocument();
  });
});
