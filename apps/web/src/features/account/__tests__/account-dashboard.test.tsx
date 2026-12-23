import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import * as listingsApi from '../../../shared/api/listings.api';
import * as marketplaceApi from '../../../shared/api/marketplace.api';
import { resetApprovedSellerForTests } from '../../../shared/hooks/use-is-approved-seller';
import * as revealsApi from '../../../shared/api/reveals.api';
import * as shortlistApi from '../../../shared/api/shortlist.api';
import { appRoutes } from '../../../test/appRouter';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
import { clearSession } from '../../../shared/stores/session.store';

/** The account as a dashboard: numbers at a glance, and a page for each part. */
const LIVE = {
  id: 'l1',
  listingCode: 'PROP-1',
  title: '2 BHK in Vidyanagar',
  status: 'published',
  isVerified: false,
  purpose: 'rent',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  createdAt: '2026-10-30T00:00:00.000Z',
} as Listing;

function mockApis() {
  const mine = [LIVE, { ...LIVE, id: 'l2', listingCode: 'PROP-2', status: 'unavailable' }];
  vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue(mine);
  vi.spyOn(listingsApi, 'fetchMyListingsPage').mockResolvedValue({ items: mine, total: mine.length });
  vi.spyOn(revealsApi, 'fetchReceivedRevealCounts').mockResolvedValue({ 'PROP-1': 3 });
  vi.spyOn(shortlistApi, 'fetchShortlist').mockResolvedValue({ items: [] });
  vi.spyOn(revealsApi, 'fetchContactReveals').mockResolvedValue({ monthlyQuota: 5, revealsRemaining: 4, items: [] } as never);
  vi.spyOn(revealsApi, 'fetchReceivedReveals').mockResolvedValue([]);
}

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />);
}

afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
  resetApprovedSellerForTests();
});

/** The server's answer to "have I applied to sell?". */
function serveSeller(status: string | null) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
    String(input).endsWith('/v1/seller/applications/mine')
      ? Response.json(
          status && {
            referenceNumber: 'BNB-SELLER-2026-100001',
            status,
            sellerTypes: ['materials'],
            businessName: 'Bengaluru Cement House',
            submittedAt: null,
            reviewerFeedback: null,
          },
        )
      : Response.json({}, { status: 404 }),
  );
}

describe('a shop owner', () => {
  test('is told on the overview how many buyers are waiting, first', async () => {
    signInAsBuyer();
    mockApis();
    serveSeller('approved');
    vi.spyOn(marketplaceApi, 'fetchWaitingEnquiryCount').mockResolvedValue(2);
    renderAt('/account');

    const link = await screen.findByRole('link', { name: '2 buyers are waiting for you to call about your materials.' });
    expect(link).toHaveAttribute('href', '/seller/enquiries?status=new');
    expect(link.closest('ul')?.querySelector('a')).toBe(link);
  });

  test('is told about them even when his listings cannot be checked', async () => {
    signInAsBuyer();
    mockApis();
    vi.spyOn(listingsApi, 'fetchMyListings').mockRejectedValue(new Error('offline'));
    serveSeller('approved');
    vi.spyOn(marketplaceApi, 'fetchWaitingEnquiryCount').mockResolvedValue(1);
    renderAt('/account');

    expect(await screen.findByRole('link', { name: /^1 buyer is waiting/ })).toBeInTheDocument();
    expect(screen.getByText(/Could not check your listings/)).toBeInTheDocument();
  });

  test('is told when the enquiries could not be checked', async () => {
    signInAsBuyer();
    mockApis();
    serveSeller('approved');
    vi.spyOn(marketplaceApi, 'fetchWaitingEnquiryCount').mockRejectedValue(new Error('offline'));
    renderAt('/account');

    expect(await screen.findByText(/Could not check your material enquiries/)).toBeInTheDocument();
  });

  test('finds the way to material enquiries on the leads page', async () => {
    signInAsBuyer();
    mockApis();
    serveSeller('approved');
    renderAt('/account/leads');

    expect(await screen.findByRole('link', { name: 'See your material enquiries' })).toHaveAttribute(
      'href',
      '/seller/enquiries',
    );
  });

  test('anybody else is not sent to a page that refuses them', async () => {
    signInAsBuyer();
    mockApis();
    serveSeller(null);
    const count = vi.spyOn(marketplaceApi, 'fetchWaitingEnquiryCount');
    renderAt('/account/leads');

    expect(await screen.findByText(/^Nobody yet/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See your material enquiries' })).toBeNull();
    expect(count).not.toHaveBeenCalled();
  });
});

describe('the account dashboard', () => {
  test('the overview counts live listings, people who asked and reveals left', async () => {
    signInAsBuyer();
    mockApis();
    renderAt('/account');

    const glance = within(await screen.findByRole('region', { name: 'At a glance' }));
    expect(await glance.findByText('of 2 posted')).toBeInTheDocument();
    expect(glance.getByRole('link', { name: /People who asked for your number\s*3/ })).toHaveAttribute('href', '/account/leads');
    expect(glance.getByRole('link', { name: /Reveals left this month\s*4/ })).toBeInTheDocument();
  });

  test('says what needs doing', async () => {
    signInAsBuyer();
    mockApis();
    renderAt('/account');

    expect(await screen.findByText(/Upload proof of ownership for “2 BHK in Vidyanagar”/)).toBeInTheDocument();
  });

  test('each section has its own address, marked in the menu', async () => {
    signInAsBuyer();
    mockApis();
    renderAt('/account/listings');

    const menu = within(await screen.findByRole('navigation', { name: 'Account' }));
    expect(menu.getByRole('link', { name: 'My listings' })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('3 people asked for your number')).toBeInTheDocument();
  });
});
