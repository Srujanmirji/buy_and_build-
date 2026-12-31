import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { PostDone, type FailedMedia } from '../components/post/PostDone';
import { EMPTY_DRAFT } from '@buybuild/utils/listing-form/post-property';
import { editListingPath, postedHealth } from '@buybuild/utils/listing-form/post-health';

/** Just posted: where it is, how to share it, and what to do next. */
const LISTING = { id: 'l1', listingCode: 'PROP-2026-000009', title: '2 BHK in Vidyanagar' } as Listing;

/** An owner's 2 BHK to rent with everything but a description and the deposit. */
const DRAFT = {
  ...EMPTY_DRAFT,
  role: 'owner' as const,
  propertyType: 'apartment' as const,
  pincode: '580029',
  locality: 'Vidyanagar',
  price: '15000',
  bedrooms: '2',
  area: '1050',
  furnishing: 'unfurnished' as const,
  availableFrom: '2027-01-01',
};

function renderDone(
  uploadedPhotos = 4,
  failedMedia: Pick<FailedMedia, 'media' | 'refusal'>[] = [],
  listing: Listing = LISTING,
) {
  render(
    <MemoryRouter>
      <PostDone
        listing={listing}
        health={postedHealth(DRAFT, uploadedPhotos)}
        failedMedia={failedMedia}
        isRetrying={false}
        onRetry={() => {}}
      />
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('after posting', () => {
  test('says the video did not go up, with a way to retry', () => {
    renderDone(4, [{ media: 'video', refusal: null }]);

    expect(screen.getByRole('alert')).toHaveTextContent('The video did not upload.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test('a video that can never go up says why, with no way to retry', () => {
    renderDone(4, [{ media: 'video', refusal: 'That file could not be read.' }]);

    expect(screen.getByRole('alert')).toHaveTextContent('The video did not upload. That file could not be read.');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Choose another file' })).toHaveAttribute(
      'href',
      editListingPath('l1', 'photos'),
    );
  });

  test('links to the listing and to managing it', () => {
    renderDone();

    expect(screen.getByRole('link', { name: 'See your listing' })).toHaveAttribute('href', '/properties/PROP-2026-000009');
    expect(screen.getByRole('link', { name: 'Manage your listings' })).toHaveAttribute('href', '/account/listings');
  });

  test('shares the listing on WhatsApp with its title and link', () => {
    renderDone();

    const href = screen.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href') ?? '';
    expect(decodeURIComponent(href)).toContain('2 BHK in Vidyanagar — http://localhost:3000/properties/PROP-2026-000009');
  });

  test('copies the link and says so', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderDone();

    await user.click(screen.getByRole('button', { name: 'Copy link' }));

    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/properties/PROP-2026-000009');
    expect(screen.getByText('Link copied.')).toBeInTheDocument();
  });

  test('shows the listing strength and at most three next actions, each linking to where it is fixed', () => {
    renderDone(1);

    // 1 photo, no description or deposit: 20 + 5 + 10 + 10 + 10 + 5 + 5 + 5 of 100.
    expect(screen.getByLabelText(/Listing strength/)).toHaveValue(70);
    expect(screen.getByText('70%')).toBeInTheDocument();
    const actions = screen.getAllByRole('link', { name: /^(Add photos|Add details|Get verified)$/ });
    expect(actions.map((link) => link.textContent)).toEqual(['Add photos', 'Add details', 'Get verified']);
    // Each tip opens the edit form on the step that asks for it; the badge is on the listings page.
    expect(actions.map((link) => link.getAttribute('href'))).toEqual([
      '/properties/edit/l1?step=photos',
      expect.stringMatching(/^\/properties\/edit\/l1\?step=/),
      '/account/listings',
    ]);
    // The live wording stays.
    expect(screen.getByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
  });

  test('a verified listing with enough photos is only asked for details, and still told how to close it', () => {
    renderDone(4, [], { ...LISTING, isVerified: true });
    // Description and deposit are still missing, so details tips remain; no photo or verify action.
    expect(screen.queryByRole('link', { name: 'Add photos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Get verified' })).not.toBeInTheDocument();
    expect(screen.getByText('Mark it rented or sold')).toBeInTheDocument();
  });

  test('an agent\'s listing under review keeps its waiting wording and still gets a score', () => {
    renderDone(4, [], { ...LISTING, status: 'pending_review' });
    expect(screen.getByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Listing strength/)).toBeInTheDocument();
    // The Verified badge proves ownership: not offered to an agent or builder.
    expect(screen.queryByRole('link', { name: 'Get verified' })).not.toBeInTheDocument();
  });
});
