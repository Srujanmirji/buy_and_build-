import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import * as listingsApi from '../../../shared/api/listings.api';
import { MyListingCard } from '../components/MyListingCard';

/** A listing near or past its 60 days: the owner is asked, and can keep it live in one press. */
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const LIVE = {
  id: '00000000-0000-4000-8000-000000000001',
  listingCode: 'PROP-1',
  title: '2 BHK in Vidyanagar',
  status: 'published',
  isVerified: true,
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  salePricePaise: 75_00_000_00,
  createdAt: '2026-10-01T00:00:00.000Z',
  expiresAt: inDays(3),
} as Listing;
const EXPIRED = { ...LIVE, status: 'expired', expiresAt: null } as Listing;

/** Holds the listing as the page does, so a saved change shows on the card. */
function Owner({ initial }: { initial: Listing }) {
  const [listing, setListing] = useState(initial);
  return (
    <MyListingCard
      listing={listing}
      askedCount={null}
      onSaved={setListing}
      onPhotosChanged={() => {}}
      onDeleted={() => {}}
    />
  );
}

function renderCard(listing: Listing) {
  render(
    <MemoryRouter>
      <Owner initial={listing} />
    </MemoryRouter>,
  );
}

const prompt = () => screen.queryByRole('status', { name: /still available/ });

afterEach(() => vi.restoreAllMocks());

describe('a listing near its expiry', () => {
  test('asks whether it is still available, in the open, not behind More', () => {
    renderCard(LIVE);

    const asked = prompt();
    expect(asked).toHaveTextContent('Is “2 BHK in Vidyanagar” still available?');
    expect(within(asked!).getByRole('button', { name: 'Keep it live' })).toBeInTheDocument();
    expect(within(asked!).getByRole('button', { name: 'It’s sold' })).toBeInTheDocument();
  });

  test('names the day it leaves search, and never a day already past', () => {
    renderCard(LIVE);
    const leaves = new Date(LIVE.expiresAt!).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
    });
    expect(prompt()).toHaveTextContent(`It leaves search on ${leaves} unless you keep it live.`);
  });

  test('past its date but not yet taken out of search: says it is due now', () => {
    // The daily job has not run yet; the listing is still live.
    renderCard({ ...LIVE, expiresAt: inDays(-0.5) } as Listing);

    expect(prompt()).toHaveTextContent('It’s due to leave search now unless you keep it live.');
  });

  test('says “rented” for a rental', () => {
    renderCard({ ...LIVE, purpose: 'rent', monthlyRentPaise: 15_000_00 } as Listing);

    expect(within(prompt()!).getByRole('button', { name: 'It’s rented' })).toBeInTheDocument();
  });

  test('asks nothing with eight days left, or with no expiry', () => {
    renderCard({ ...LIVE, expiresAt: inDays(8) } as Listing);
    expect(prompt()).toBeNull();
  });

  test('asks nothing of a listing with no expiry date', () => {
    renderCard({ ...LIVE, expiresAt: null } as Listing);
    expect(prompt()).toBeNull();
  });

  test('Keep it live renews it, and the question goes away', async () => {
    const user = userEvent.setup();
    const renew = vi
      .spyOn(listingsApi, 'renewListing')
      .mockResolvedValue({ ...LIVE, expiresAt: inDays(60) } as Listing);
    const pause = vi.spyOn(listingsApi, 'setListingPaused');
    const availability = vi.spyOn(listingsApi, 'setListingAvailability');
    renderCard(LIVE);

    await user.click(screen.getByRole('button', { name: 'Keep it live' }));

    expect(renew).toHaveBeenCalledWith(LIVE.id);
    expect(pause).not.toHaveBeenCalled();
    expect(availability).not.toHaveBeenCalled();
    const done = await screen.findByText(/Live for another 60 days/);
    expect(prompt()).toBeNull();
    // The pressed button left with the question; the reader lands on what happened.
    await waitFor(() => expect(done).toHaveFocus());
  });

  test('It’s sold marks it sold', async () => {
    const user = userEvent.setup();
    const availability = vi
      .spyOn(listingsApi, 'setListingAvailability')
      .mockResolvedValue({ ...LIVE, status: 'unavailable', expiresAt: null } as Listing);
    renderCard(LIVE);

    await user.click(screen.getByRole('button', { name: 'It’s sold' }));

    expect(availability).toHaveBeenCalledWith(LIVE.id, { isAvailable: false });
    expect(await screen.findByText('Sold or rented')).toBeInTheDocument();
    expect(prompt()).toBeNull();
    await waitFor(() => expect(screen.getByText(/Marked sold/)).toHaveFocus());
  });

  test('a refusal keeps the card and says why', async () => {
    const user = userEvent.setup();
    vi.spyOn(listingsApi, 'renewListing').mockRejectedValue(
      new Error('This listing can no longer be renewed.'),
    );
    renderCard(LIVE);

    await user.click(screen.getByRole('button', { name: 'Keep it live' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This listing can no longer be renewed.',
    );
    expect(prompt()).not.toBeNull();
  });
});

describe('an expired listing', () => {
  test('says Expired and offers Renew; no View, share or copy link', async () => {
    const user = userEvent.setup();
    renderCard(EXPIRED);

    expect(screen.getByRole('status', { name: 'Expired after 60 days' })).toHaveTextContent(
      'Buyers can’t find it. Renew to put it back in search for another 60 days.',
    );
    expect(screen.getByRole('button', { name: 'Renew' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View' })).toBeNull();
    expect(screen.queryByRole('link', { name: '2 BHK in Vidyanagar' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.queryByRole('link', { name: 'Share on WhatsApp' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  test('Renew puts it back live', async () => {
    const user = userEvent.setup();
    const renew = vi
      .spyOn(listingsApi, 'renewListing')
      .mockResolvedValue({ ...LIVE, expiresAt: inDays(60) } as Listing);
    renderCard(EXPIRED);

    await user.click(screen.getByRole('button', { name: 'Renew' }));

    expect(renew).toHaveBeenCalledWith(EXPIRED.id);
    expect(await screen.findByText('Live')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renew' })).toBeNull();
  });
});
