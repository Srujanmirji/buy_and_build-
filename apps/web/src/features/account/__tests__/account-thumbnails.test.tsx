import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Listing, PublicListing } from '@buybuild/contracts/types';
import * as search from '../../../shared/api/listings-search.api';
import * as shortlist from '../../../shared/api/shortlist.api';
import { RECENTLY_VIEWED } from '../../../shared/lib/browser-lists';
import { MyListingCard } from '../components/MyListingCard';
import { RecentlyViewed } from '../components/RecentlyViewed';
import { SavedListings } from '../components/SavedListings';

const PHOTO = '/v1/listings/photos/00000000-0000-4000-8000-000000000001';
const LISTING = {
  id: '00000000-0000-4000-8000-000000000002',
  listingCode: 'PROP-1',
  title: '2 BHK in Vidyanagar',
  status: 'published',
  purpose: 'rent',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  monthlyRentPaise: 15_000_00,
  createdAt: '2026-10-30T00:00:00.000Z',
  coverImageUrl: PHOTO,
  isAvailable: true,
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

async function thumbnail(ui: React.ReactElement) {
  const { container } = render(<MemoryRouter>{ui}</MemoryRouter>);
  await screen.findByText('2 BHK in Vidyanagar');
  return container.querySelector('img')!;
}

describe('account thumbnails ask for the small photo', () => {
  test('saved properties', async () => {
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({
      items: [LISTING as unknown as PublicListing],
    } as Awaited<ReturnType<typeof shortlist.fetchShortlist>>);
    expect(await thumbnail(<SavedListings />)).toHaveAttribute('src', `${PHOTO}?w=480`);
  });

  test('recently viewed', async () => {
    localStorage.setItem(RECENTLY_VIEWED.key, JSON.stringify(['PROP-1']));
    vi.spyOn(search, 'fetchPublicListing').mockResolvedValue(LISTING as unknown as PublicListing);
    expect(await thumbnail(<RecentlyViewed />)).toHaveAttribute('src', `${PHOTO}?w=480`);
  });

  test('my listing card, loaded only when near the screen', async () => {
    const image = await thumbnail(
      <MyListingCard
        listing={LISTING as unknown as Listing}
        askedCount={0}
        onSaved={() => {}}
        onPhotosChanged={() => {}}
        onDeleted={() => {}}
      />,
    );
    expect(image).toHaveAttribute('src', `${PHOTO}?w=480`);
    expect(image).toHaveAttribute('loading', 'lazy');
  });
});
