import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/api/listings.api');
vi.mock('../../../shared/api/projects.api');
vi.mock('../../../shared/api/reports.api');

import { fetchReportedListings, resolveListingReports } from '../../../shared/api/listings.api';
import { fetchReportedPages, resolvePageReports } from '../../../shared/api/projects.api';
import { fetchReportedSubjects } from '../../../shared/api/reports.api';
import { AbuseQueueView } from '../components/AbuseQueueView';

const report = {
  listingId: 'l1',
  listingCode: 'BNB-P-1042',
  title: '2 BHK in Vidyanagar',
  isHidden: false,
  openReports: 1,
  reasons: { listed_by_broker: 1, sold_or_rented: 0, wrong_info: 0, not_genuine: 0, abusive: 0 },
  notes: [],
  firstReportedAt: '2026-10-18T09:00:00.000Z',
};

describe('AbuseQueueView', () => {
  // Reported projects, builders, materials and businesses render beside listings; keep that queue empty here.
  beforeEach(() => {
    vi.mocked(fetchReportedPages).mockResolvedValue([]);
    vi.mocked(fetchReportedSubjects).mockResolvedValue([]);
  });

  it('lists the reports buyers actually filed', async () => {
    vi.mocked(fetchReportedListings).mockResolvedValue([report]);
    render(<AbuseQueueView />);

    expect(await screen.findByText('2 BHK in Vidyanagar')).toBeInTheDocument();
    expect(screen.getByText('Listed by a broker: 1')).toBeInTheDocument();
  });

  // The bug this replaced: three hard-coded reports and a "12 High Priority"
  // badge in front of a queue nobody had filed anything into.
  it('says nothing is reported rather than inventing reports', async () => {
    vi.mocked(fetchReportedListings).mockResolvedValue([]);
    render(<AbuseQueueView />);

    expect((await screen.findAllByText('Nothing reported.')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/REP-88902|High Priority/)).not.toBeInTheDocument();
  });

  // A list holds the most-reported ones, so there may be more once these are dealt with.
  it('asks for the next reported listings after the last one is dealt with', async () => {
    vi.mocked(fetchReportedListings)
      .mockResolvedValueOnce([report])
      .mockResolvedValue([{ ...report, listingId: 'l2', title: '3 BHK in Keshwapur' }]);
    vi.mocked(resolveListingReports).mockResolvedValue(undefined as never);
    render(<AbuseQueueView />);

    await userEvent.click(await screen.findByRole('button', { name: /Dismiss/ }));

    expect(await screen.findByText('3 BHK in Keshwapur')).toBeInTheDocument();
    expect(screen.getByText(/Reports on BNB-P-1042 dismissed/)).toBeInTheDocument();
  });

  it('asks for the next reported pages after the last one is dealt with', async () => {
    const page = {
      subjectType: 'builder' as const,
      subjectId: 'b1',
      name: 'Asha Builders',
      code: 'asha-builders',
      openReports: 1,
      reasons: { not_genuine: 1 },
      notes: [],
      firstReportedAt: report.firstReportedAt,
    };
    vi.mocked(fetchReportedListings).mockResolvedValue([]);
    vi.mocked(fetchReportedPages)
      .mockResolvedValueOnce([page] as never)
      .mockResolvedValue([{ ...page, subjectId: 'b2', name: 'Kala Builders' }] as never);
    vi.mocked(resolvePageReports).mockResolvedValue(undefined as never);
    render(<AbuseQueueView />);

    await userEvent.click(await screen.findByRole('button', { name: /Dismiss/ }));

    expect(await screen.findByText('Kala Builders')).toBeInTheDocument();
    expect(screen.getByText('Reports on Asha Builders dismissed.')).toBeInTheDocument();
  });

  it('surfaces a load failure instead of an empty queue', async () => {
    vi.mocked(fetchReportedListings).mockRejectedValue(new Error('Admin access required.'));
    render(<AbuseQueueView />);

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Admin access required.'),
    );
  });
});
