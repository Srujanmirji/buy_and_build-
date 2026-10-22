import { describe, expect, test, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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

function renderSection() {
  render(
    <MemoryRouter>
      <YourListings />
    </MemoryRouter>,
  );
}

describe('your listings', () => {
  afterEach(() => vi.restoreAllMocks());

  test('a live listing links to its page, with its price', async () => {
    vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue([LIVE]);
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
    vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue([
      { ...LIVE, status: 'rejected', reviewerFeedback: 'Photos are of a different flat.' } as Listing,
    ]);
    renderSection();

    expect(await screen.findByText('Taken down: Photos are of a different flat.')).toBeInTheDocument();
  });

  test('no listings yet points to posting one', async () => {
    vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue([]);
    renderSection();

    expect(await screen.findByText(/You have not posted a property yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Post a property' })).toHaveAttribute('href', '/properties/post');
  });

  test('a failed load says so, and can be tried again', async () => {
    vi.spyOn(listingsApi, 'fetchMyListings').mockRejectedValue(new Error('Server down'));
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
