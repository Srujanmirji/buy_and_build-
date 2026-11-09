import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { RecentlyViewed } from '../components/RecentlyViewed';
import { AccountActivityPage } from '../routes/AccountActivityPage';
import * as search from '../../../shared/api/listings-search.api';
import { RECENTLY_VIEWED } from '../../../shared/lib/browser-lists';

/** The account's own view of what this browser opened lately. */
const listing = (code: string, title: string, isAvailable = true) =>
  ({
    id: code,
    listingCode: code,
    title,
    purpose: 'rent',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    monthlyRentPaise: 18_000_00,
    salePricePaise: null,
    coverImageUrl: null,
    isVerified: false,
    isAvailable,
  }) as unknown as PublicListing;

function renderWith(codes: string[]) {
  localStorage.setItem(RECENTLY_VIEWED.key, JSON.stringify(codes));
  render(
    <MemoryRouter>
      <RecentlyViewed />
    </MemoryRouter>,
  );
}

describe('recently viewed on the account', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  test('lists what was opened, newest first, linking to each, and drops what has gone', async () => {
    const found: Record<string, PublicListing | null> = {
      'PROP-2': listing('PROP-2', '3 BHK in Keshwapur'),
      'PROP-1': listing('PROP-1', '2 BHK in Vidyanagar'),
      'PROP-3': listing('PROP-3', 'Rented flat', false),
      'PROP-4': null,
    };
    vi.spyOn(search, 'fetchPublicListing').mockImplementation(async (code) => found[code] ?? null);
    renderWith(['PROP-2', 'PROP-1', 'PROP-3', 'PROP-4']);

    const links = await screen.findAllByRole('link', { name: /BHK/ });
    expect(links.map((link) => link.textContent)).toEqual(['3 BHK in Keshwapur', '2 BHK in Vidyanagar']);
    expect(links[0]).toHaveAttribute('href', '/properties/PROP-2');
    expect(screen.getAllByText(/₹18,000 a month/)).toHaveLength(2);
    expect(screen.getByText('Kept in this browser only.')).toBeInTheDocument();
  });

  test('nothing viewed yet says what will appear and where to start', () => {
    renderWith([]);

    expect(screen.getByText(/Listings you open appear here/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse properties' })).toHaveAttribute('href', '/properties');
  });

  test('everything viewed has since gone says so rather than nothing', async () => {
    vi.spyOn(search, 'fetchPublicListing').mockResolvedValue(null);
    renderWith(['PROP-9']);

    expect(await screen.findByText(/have since been rented, sold or taken down/)).toBeInTheDocument();
  });

  test('a failed load says so', async () => {
    vi.spyOn(search, 'fetchPublicListing').mockRejectedValue(new Error('offline'));
    renderWith(['PROP-1']);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the listings you viewed');
  });

  test('the overview shows the first few and links to My activity for the rest', async () => {
    vi.spyOn(search, 'fetchPublicListing').mockImplementation(async (code) => listing(code, `Flat ${code}`));
    localStorage.setItem(RECENTLY_VIEWED.key, JSON.stringify(['A', 'B', 'C', 'D', 'E']));
    render(
      <MemoryRouter>
        <RecentlyViewed limit={4} seeAllTo="/account/activity" />
      </MemoryRouter>,
    );

    expect(await screen.findAllByRole('link', { name: /^Flat/ })).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/account/activity');
  });

  test('My activity shows everything viewed, and points to saved, searches and contacts', async () => {
    vi.spyOn(search, 'fetchPublicListing').mockImplementation(async (code) => listing(code, `Flat ${code}`));
    localStorage.setItem(RECENTLY_VIEWED.key, JSON.stringify(['A', 'B', 'C', 'D', 'E']));
    render(
      <MemoryRouter>
        <AccountActivityPage />
      </MemoryRouter>,
    );

    expect(await screen.findAllByRole('link', { name: /^Flat/ })).toHaveLength(5);
    expect(screen.queryByRole('link', { name: 'See all' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Saved properties/ })).toHaveAttribute('href', '/account/saved');
    expect(screen.getByRole('link', { name: /Saved searches/ })).toHaveAttribute('href', '/account/searches');
    expect(screen.getByRole('link', { name: /Numbers you revealed/ })).toHaveAttribute('href', '/account/contacts');
  });
});
