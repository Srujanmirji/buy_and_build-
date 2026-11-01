import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Listing, PublicListing } from '@buybuild/contracts/types';
import * as listingsApi from '../../../shared/api/listings.api';
import { PublicListingDetail } from '../components/PublicListingDetail';

vi.mock('../../../shared/stores/session.store', () => ({
  useSession: () => ({ user: { id: 'user-1' } }),
}));

const LISTING: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-125629',
  title: '2 BHK flat for sale in Dharwad Vidyagiri',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyagiri',
  city: 'Dharwad',
  state: 'Karnataka',
  listedBy: 'owner',
  salePricePaise: 4_60_00_000_00,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-11-01T00:00:00.000Z',
};

function renderPage() {
  return render(
    <MemoryRouter>
      <PublicListingDetail listing={LISTING} />
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('a listing seen by the person who posted it', () => {
  it('offers to manage it instead of revealing their own number', async () => {
    vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue([{ listingCode: LISTING.listingCode } as Listing]);
    renderPage();

    expect(await screen.findByRole('region', { name: 'Your listing' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage your listing' })).toHaveAttribute('href', '/account/listings');
    expect(screen.queryByText(/Reveal contact number/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Contact Owner/ })).not.toBeInTheDocument();
  });

  it('still offers contact on somebody else’s listing', async () => {
    const mine = vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue([{ listingCode: 'PROP-2026-000009' } as Listing]);
    renderPage();

    await vi.waitFor(() => expect(mine).toHaveBeenCalled());
    expect(screen.getByRole('region', { name: 'Contact the owner' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your listing' })).not.toBeInTheDocument();
  });
});
