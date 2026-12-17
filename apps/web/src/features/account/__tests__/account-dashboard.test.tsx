import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import * as listingsApi from '../../../shared/api/listings.api';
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
