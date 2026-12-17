import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import * as listingsApi from '../../../shared/api/listings.api';
import * as revealsApi from '../../../shared/api/reveals.api';
import { MyListingCard } from '../components/MyListingCard';
import { ReceivedReveals } from '../components/ReceivedReveals';

/** An owner's listing card: what it shows, and what they can do from it. */
const LIVE = {
  id: '00000000-0000-4000-8000-000000000001',
  listingCode: 'PROP-1',
  title: '2 BHK in Vidyanagar',
  status: 'published',
  isVerified: false,
  purpose: 'rent',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  monthlyRentPaise: 15_000_00,
  createdAt: '2026-10-30T00:00:00.000Z',
  coverImageUrl: '/v1/listings/photos/cover',
} as Listing;

function renderCard(listing: Listing = LIVE, askedCount: number | null = 3) {
  render(
    <MemoryRouter>
      <MyListingCard
        listing={listing}
        askedCount={askedCount}
        onSaved={() => {}}
        onPhotosChanged={() => {}}
        onDeleted={() => {}}
      />
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('an owner’s listing card', () => {
  test('says how many times it has been viewed, and nothing when the count is absent', () => {
    renderCard({ ...LIVE, viewCount: 1204 });
    expect(screen.getByText('1,204 views')).toBeInTheDocument();
    cleanup();

    renderCard({ ...LIVE, viewCount: 1 });
    expect(screen.getByText('1 view')).toBeInTheDocument();
    cleanup();

    renderCard();
    expect(screen.queryByText(/\bviews?\b/)).not.toBeInTheDocument();
  });

  test('shows the cover, that it is not verified, and links to its page and its leads', () => {
    renderCard();

    expect(document.querySelector('img')).toHaveAttribute('src', '/v1/listings/photos/cover');
    expect(screen.getByText('Not verified')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View' })).toHaveAttribute(
      'href',
      '/properties/PROP-1',
    );
    expect(screen.getByRole('link', { name: '3 people asked for your number' })).toHaveAttribute(
      'href',
      '/account/leads?listing=PROP-1',
    );
  });

  test('keeps the less frequent actions behind More, closed until asked for', async () => {
    const user = userEvent.setup();
    renderCard();
    const more = screen.getByRole('button', { name: 'More' });

    expect(screen.queryByRole('link', { name: 'Share on WhatsApp' })).not.toBeInTheDocument();
    await user.click(more);

    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Share on WhatsApp' })).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me'),
    );
    for (const name of ['Mark as rented', 'Get verified', 'Copy link', 'Delete']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }

    // Escape closes it and puts the keyboard back where it was.
    await user.keyboard('{Escape}');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more).toHaveFocus();
  });

  test('Pause in the menu pauses the listing; a paused one offers Resume and no Mark as rented', async () => {
    const user = userEvent.setup();
    const pause = vi
      .spyOn(listingsApi, 'setListingPaused')
      .mockResolvedValue({ ...LIVE, status: 'paused' } as Listing);
    renderCard();

    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pause).toHaveBeenCalledWith(LIVE.id, { isPaused: true });
    expect(await screen.findByText(/Paused\. It is out of search/)).toBeInTheDocument();

    cleanup();
    renderCard({ ...LIVE, status: 'paused' } as Listing);
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as rented' })).not.toBeInTheDocument();
  });

  test('a listing our team hid offers no status change at all', async () => {
    const user = userEvent.setup();
    renderCard({ ...LIVE, status: 'under_review' } as Listing);

    expect(screen.getByText('Hidden for a check')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More' }));
    for (const name of ['Pause', 'Resume', 'Mark as rented', 'Put back on the market']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  test('Delete in the menu still asks before deleting', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(screen.getByRole('alertdialog', { name: /permanently\?/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument();
  });

  test('opens the photos, and makes another one the cover', async () => {
    const user = userEvent.setup();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([
      { id: 'p1', url: '/p1', isCover: true, kind: 'photo', tag: null, removedReason: null },
      { id: 'p2', url: '/p2', isCover: false, kind: 'photo', tag: null, removedReason: null },
    ]);
    const setCover = vi.spyOn(listingsApi, 'setListingCover').mockResolvedValue();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Photos' }));
    const photos = within(
      await screen.findByRole('region', { name: 'Photos of 2 BHK in Vidyanagar' }),
    );
    await user.click(await photos.findByRole('button', { name: 'Make photo 2 the cover' }));

    expect(setCover).toHaveBeenCalledWith(LIVE.id, 'p2');
    expect(await photos.findByText('Cover changed.')).toBeInTheDocument();
  });

  test('offers verification only until it is verified', () => {
    renderCard({ ...LIVE, isVerified: true });

    expect(screen.queryByRole('button', { name: 'Get verified' })).not.toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  test('a taken-down listing offers no editing, photos or sharing', () => {
    renderCard({ ...LIVE, status: 'rejected', reviewerFeedback: 'Wrong photos.' });

    expect(screen.getByText('Why it was taken down')).toBeInTheDocument();
    expect(screen.getByText('Wrong photos.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Photos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Share on WhatsApp' })).not.toBeInTheDocument();
  });

  test.each(['rejected', 'archived'])('a %s listing offers to post again, and says the photos stay behind', (status) => {
    renderCard({ ...LIVE, status, reviewerFeedback: 'Wrong photos.' });

    expect(screen.getByRole('button', { name: /post again with these details/i })).toBeInTheDocument();
    expect(screen.getByText(/photos stay with this one, so add them again/i)).toBeInTheDocument();
  });

  test('a live listing does not offer to post again', () => {
    renderCard();

    expect(screen.queryByRole('button', { name: /post again/i })).not.toBeInTheDocument();
  });
});

describe('leads opened from one listing', () => {
  test('show only that listing’s leads', async () => {
    vi.spyOn(revealsApi, 'fetchReceivedReveals').mockResolvedValue([
      {
        id: 'a',
        kind: 'reveal',
        message: null,
        subjectType: 'listing',
        subjectCode: 'PROP-1',
        subjectName: 'Flat one',
        buyerName: 'Ravi',
        buyerPhone: '+919845012345',
        revealedAt: '2026-10-31T00:00:00.000Z',
        status: 'new',
      },
      {
        id: 'b',
        kind: 'reveal',
        message: null,
        subjectType: 'listing',
        subjectCode: 'PROP-2',
        subjectName: 'Flat two',
        buyerName: 'Asha',
        buyerPhone: '+919900112233',
        revealedAt: '2026-10-30T00:00:00.000Z',
        status: 'new',
      },
    ]);
    render(
      <MemoryRouter initialEntries={['/account/leads?listing=PROP-1']}>
        <ReceivedReveals />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Ravi')).toBeInTheDocument();
    expect(screen.queryByText('Asha')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Show all leads' })).toHaveAttribute(
      'href',
      '/account/leads',
    );
  });
});

describe('the strength bar on a card', () => {
  const THIN = {
    photoCount: 0,
    descriptionLength: 0,
    hasArea: true,
    hasBedrooms: true,
    hasDeposit: true,
    hasAvailableFrom: true,
    hasPossession: false,
  };

  test('shows how complete it is and the next steps, each opening the edit form where it is fixed', () => {
    renderCard({
      ...LIVE,
      furnishing: 'semi_furnished',
      pincode: '580031',
      completeness: THIN,
    } as Listing);

    expect(screen.getByRole('progressbar', { name: 'Listing strength' })).toHaveAttribute(
      'aria-valuenow',
      '55',
    );
    expect(screen.getByText(/Add a photo/)).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Add photos' })).toHaveAttribute(
      'href',
      `/properties/edit/${LIVE.id}?step=photos`,
    );
    // The description is written beside the title, on the photos step.
    expect(screen.getByRole('link', { name: 'Add details' })).toHaveAttribute(
      'href',
      `/properties/edit/${LIVE.id}?step=photos`,
    );
  });

  test('says it is complete, and offers only the badge, once everything is filled in', () => {
    renderCard({
      ...LIVE,
      furnishing: 'semi_furnished',
      pincode: '580031',
      completeness: { ...THIN, photoCount: 4, descriptionLength: 90 },
    } as Listing);

    expect(screen.getByRole('progressbar', { name: 'Listing strength' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    expect(screen.getByText(/upload proof for the Verified badge/)).toBeInTheDocument();
  });

  test('no bar for a rented listing', () => {
    renderCard({ ...LIVE, status: 'unavailable', completeness: THIN } as Listing);

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
