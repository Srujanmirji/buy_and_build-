import { describe, expect, test, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { YourListings } from '../components/YourListings';
import * as listingsApi from '../../../shared/api/listings.api';

/** An owner's own listings on the account page, where "Post Property" now sends them. */
const LIVE = {
  id: 'l-1',
  listingCode: 'PROP-2026-000009',
  title: '2 BHK flat for rent in Vidyanagar',
  status: 'published',
  purpose: 'rent',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Dharwad',
  monthlyRentPaise: 15_000_00,
  salePricePaise: null,
  isVerified: false,
  reviewerFeedback: null,
  createdAt: '2026-10-22T10:00:00.000Z',
} as unknown as Listing;

function mockMine(items: Listing[]) {
  return vi.spyOn(listingsApi, 'fetchMyListingsPage').mockResolvedValue({ items, total: items.length });
}

function renderSection(url = '/account/listings') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <YourListings />
    </MemoryRouter>,
  );
}

describe('your listings', () => {
  afterEach(() => vi.restoreAllMocks());

  test('a live listing links to its page, with its price', async () => {
    mockMine([LIVE]);
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
    renderSection();

    expect(await screen.findByRole('link', { name: LIVE.title })).toHaveAttribute(
      'href',
      '/properties/PROP-2026-000009',
    );
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText(/₹15,000 a month/)).toBeInTheDocument();
  });

  test('a listing taken down shows the reviewer’s note', async () => {
    mockMine([
      { ...LIVE, status: 'rejected', reviewerFeedback: 'Photos are of a different flat.' } as Listing,
    ]);
    renderSection();

    expect(await screen.findByText('Photos are of a different flat.')).toBeInTheDocument();
    expect(screen.getByText('Why it was taken down')).toBeInTheDocument();
  });

  test('no listings yet points to posting one', async () => {
    mockMine([]);
    renderSection();

    expect(await screen.findByText(/You have not posted a property yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Post a property' })).toHaveAttribute('href', '/properties/post');
  });

  test('a failed load says so, and can be tried again', async () => {
    vi.spyOn(listingsApi, 'fetchMyListingsPage').mockRejectedValue(new Error('Server down'));
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test('tabs narrow the list by status, offering only statuses that have listings', async () => {
    mockMine([
      LIVE,
      { ...LIVE, id: 'l-2', listingCode: 'PROP-2', title: 'Flat that went', status: 'unavailable' } as Listing,
      { ...LIVE, id: 'l-3', listingCode: 'PROP-3', title: 'Another live flat' } as Listing,
    ]);
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
    renderSection();

    const tabs = within(await screen.findByRole('group', { name: 'Show listings that are' }));
    expect(tabs.getAllByRole('button').map((tab) => tab.textContent)).toEqual([
      'All · 3',
      'Live · 2',
      'Sold or rented · 1',
    ]);
    expect(tabs.getByRole('button', { name: 'All · 3' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(tabs.getByRole('button', { name: 'Sold or rented · 1' }));

    expect(tabs.getByRole('button', { name: 'Sold or rented · 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: 'Flat that went' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: LIVE.title })).not.toBeInTheDocument();
  });

  test('the status in the URL is the one shown, and one status alone needs no tabs', async () => {
    mockMine([LIVE]);
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
    renderSection('/account/listings?status=unavailable');

    // Opened on a status with nothing in it: still says so, with the way back.
    expect(await screen.findByText('None of your listings are sold or rented right now.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All · 1' }));
    expect(screen.getByRole('link', { name: LIVE.title })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Show listings that are' })).not.toBeInTheDocument();
  });

  test('renewing under “Expired” keeps the card, now Live, and says it worked', async () => {
    const expired = { ...LIVE, status: 'expired', expiresAt: null } as unknown as Listing;
    mockMine([expired]);
    vi.spyOn(listingsApi, 'renewListing').mockResolvedValue({
      ...LIVE,
      expiresAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
    } as Listing);
    renderSection('/account/listings?status=expired');

    fireEvent.click(await screen.findByRole('button', { name: 'Renew' }));

    const done = await screen.findByText('Renewed. Live for another 60 days.');
    await waitFor(() => expect(done).toHaveFocus());
    expect(screen.getByRole('link', { name: LIVE.title })).toBeInTheDocument();
    expect(screen.queryByText(/None of your listings are/)).toBeNull();
  });

  test('a listing kept after it changed leaves once the filter changes', async () => {
    const other = { ...LIVE, id: 'l-2', listingCode: 'PROP-2026-000010', title: 'Shop on Station Road' } as Listing;
    mockMine([LIVE, other]);
    vi.spyOn(listingsApi, 'setListingAvailability').mockResolvedValue({ ...LIVE, status: 'unavailable' } as Listing);
    renderSection('/account/listings?status=published');

    const card = (await screen.findByRole('link', { name: LIVE.title })).closest('li') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: 'More' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Mark as rented' }));
    expect(await screen.findByText(/Marked rented/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sold or rented/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Live/ }));

    expect(screen.getByText('Shop on Station Road')).toBeInTheDocument();
    expect(screen.queryByText(LIVE.title)).toBeNull();
  });

  test('two renewals in flight at once both keep their cards', async () => {
    const first = { ...LIVE, status: 'expired', expiresAt: null } as unknown as Listing;
    const second = { ...first, id: 'l-2', listingCode: 'PROP-2026-000010', title: 'Shop on Station Road' } as Listing;
    mockMine([first, second]);
    const finish: Array<() => void> = [];
    vi.spyOn(listingsApi, 'renewListing').mockImplementation(
      (id) =>
        new Promise((done) =>
          finish.push(() => done({ ...(id === first.id ? first : second), status: 'published' } as Listing)),
        ),
    );
    renderSection('/account/listings?status=expired');

    const renews = await screen.findAllByRole('button', { name: 'Renew' });
    fireEvent.click(renews[0]!);
    fireEvent.click(renews[1]!);
    finish[0]!();
    finish[1]!();

    expect(await screen.findAllByText('Renewed. Live for another 60 days.')).toHaveLength(2);
    expect(screen.getByText(LIVE.title)).toBeInTheDocument();
    expect(screen.getByText('Shop on Station Road')).toBeInTheDocument();
  });

  test('a renewal that lands after the filter changed does not drop a card kept under the new one', async () => {
    const expired = { ...LIVE, status: 'expired', expiresAt: null } as unknown as Listing;
    const live = { ...LIVE, id: 'l-2', listingCode: 'PROP-2026-000010', title: 'Shop on Station Road' } as Listing;
    const live2 = { ...live, id: 'l-3', listingCode: 'PROP-2026-000011', title: 'Plot in Keshwapur' } as Listing;
    mockMine([expired, live, live2]);
    let finishRenew: () => void = () => undefined;
    vi.spyOn(listingsApi, 'renewListing').mockReturnValue(
      new Promise((done) => (finishRenew = () => done({ ...expired, status: 'published' } as Listing))),
    );
    vi.spyOn(listingsApi, 'setListingAvailability').mockResolvedValue({ ...live, status: 'unavailable' } as Listing);
    renderSection('/account/listings?status=expired');

    fireEvent.click(await screen.findByRole('button', { name: 'Renew' }));
    fireEvent.click(screen.getByRole('button', { name: /^Live/ }));
    const shop = (await screen.findByText('Shop on Station Road')).closest('li') as HTMLElement;
    fireEvent.click(within(shop).getByRole('button', { name: 'More' }));
    fireEvent.click(within(shop).getByRole('button', { name: 'Mark as rented' }));
    expect(await screen.findByText(/Marked rented/)).toBeInTheDocument();

    finishRenew();
    await new Promise((settle) => setTimeout(settle, 0));

    expect(screen.getByText('Shop on Station Road')).toBeInTheDocument();
  });

  test('an owner with more than a page of listings can reach the older ones', async () => {
    // The API pages at 100; the oldest listing, nearest expiry, sits past the first page.
    const newer = Array.from({ length: 2 }, (_, index) => ({ ...LIVE, id: `new-${index}`, title: `Newer flat ${index}` }));
    const oldest = { ...LIVE, id: 'old-1', listingCode: 'PROP-2026-000001', title: 'Oldest flat' } as Listing;
    const page = vi
      .spyOn(listingsApi, 'fetchMyListingsPage')
      .mockResolvedValueOnce({ items: newer, total: 3 })
      .mockResolvedValueOnce({ items: [oldest], total: 3 });
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
    renderSection();

    expect(await screen.findByText('Showing 2 of 3 listings')).toBeInTheDocument();
    expect(screen.queryByText('Oldest flat')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show more listings' }));

    expect(await screen.findByText('Oldest flat')).toBeInTheDocument();
    expect(page).toHaveBeenLastCalledWith(2);
    expect(screen.queryByRole('button', { name: 'Show more listings' })).not.toBeInTheDocument();
  });
});
