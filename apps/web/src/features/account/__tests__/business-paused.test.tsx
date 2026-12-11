import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../../shared/api/businesses.api');
vi.mock('../../../shared/api/interests.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/interests.api')>()),
  interestSummary: vi.fn().mockResolvedValue({
    thisMonth: 0,
    lastMonth: 0,
    thisWeek: 0,
    today: 0,
    topService: null,
    topArea: null,
    areas: [],
    recent: [],
  }),
}));
vi.mock('../../../shared/api/provider-checks.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/provider-checks.api')>()),
  myChecks: vi.fn().mockResolvedValue({
    kinds: ['identity', 'gstin', 'trade_licence'],
    checks: [],
    isVerified: false,
  }),
}));

import type { OwnProvider } from '@buybuild/contracts/types';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { AccountBusinessPage } from '../routes/AccountBusinessPage';

const BUSINESS: OwnProvider = {
  id: '9b2f1c4e-0000-4000-8000-0000000000e1',
  listingCode: 'SRV-2026-000001',
  businessName: 'Hubli Plumbing Works',
  category: 'plumbers',
  locality: 'Deshpande Nagar',
  city: 'Dharwad',
  experienceYears: 4,
  projectsCompleted: 12,
  ratingCount: 0,
  averageRating: null,
  isVerified: true,
  publishedAt: '2026-11-01T10:00:00.000Z',
  status: 'published',
  reviewerFeedback: null,
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <AccountBusinessPage />
    </MemoryRouter>,
  );

describe('the owner’s business dashboard', () => {
  afterEach(cleanup);

  test('a business our team paused says why, so the owner is told', async () => {
    vi.mocked(myBusinesses).mockResolvedValue([
      { ...BUSINESS, status: 'paused', reviewerFeedback: 'Threatening customers on calls' },
    ]);
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Paused by our team, so people cannot find it: Threatening customers on calls',
    );
  });

  test('a live business shows no notice', async () => {
    vi.mocked(myBusinesses).mockResolvedValue([BUSINESS]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Hubli Plumbing Works' })).toBeInTheDocument();
    expect(screen.queryByText(/Paused by our team/)).not.toBeInTheDocument();
  });
});
