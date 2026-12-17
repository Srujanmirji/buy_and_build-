import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchMyListings } from '../api/listings.api';

const listing = (index: number) => ({
  id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  listingCode: `PROP-2026-${String(index).padStart(6, '0')}`,
  title: `Listing ${index}`,
  purpose: 'sale',
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580021',
  salePricePaise: 60_00_000_00,
  monthlyRentPaise: null,
  referralCode: null,
  reviewerFeedback: null,
  isVerified: false,
  createdAt: '2026-08-17T12:00:00.000Z',
});

const page = (from: number, count: number, total: number | null) =>
  new Response(JSON.stringify(Array.from({ length: count }, (_, index) => listing(from + index))), {
    status: 200,
    headers: total === null ? {} : { 'X-Total-Count': String(total) },
  });

/** Owners with more than 100 listings: ownership, drafts and counts must see the oldest. */
describe('fetchMyListings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('walks past the newest 100 to the owner’s oldest listing', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(page(0, 100, 101)).mockResolvedValueOnce(page(100, 1, 101));
    vi.stubGlobal('fetch', fetch);

    const mine = await fetchMyListings();

    expect(mine).toHaveLength(101);
    expect(mine[100]?.listingCode).toBe('PROP-2026-000100');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/v1/listings?limit=100&offset=0',
      '/v1/listings?limit=100&offset=100',
    ]);
  });

  it('asks once when an older API sends no total', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(page(0, 3, null));
    vi.stubGlobal('fetch', fetch);

    expect(await fetchMyListings()).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
