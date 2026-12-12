import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ModerationQueueItem } from '@buybuild/contracts/types';
import { ListingModerationQueue } from '../components/ListingModerationQueue';
import { ApiError } from '../../../shared/api/problem';

/**
 * "Keep & pay" spends ₹400, so the moderator has to see what they are keeping:
 * the description, the photos, the video and the public page, and a warning
 * when the text carries a number that would let buyers skip contact gating.
 */
vi.mock('../../../shared/api/listings.api', () => ({
  fetchModerationQueue: vi.fn(),
  moderateListing: vi.fn(),
  fetchListingDocumentsForReview: vi.fn().mockResolvedValue([]),
  uploadListingDocument: vi.fn(),
  setListingVerification: vi.fn(),
  listingDocumentUrl: (id: string) => `/v1/listings/documents/${id}`,
}));

const PHOTO_ID = '0b8a3f8e-6a0c-4b4e-9d2f-1f6f3c1e2a10';

const ITEM: ModerationQueueItem = {
  id: 'listing-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Gokul Road',
  purpose: 'sale' as const,
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580030',
  salePricePaise: 7500000000,
  monthlyRentPaise: null,
  referralCode: null,
  reviewerFeedback: null,
  isVerified: false,
  createdAt: '2026-08-17T12:00:00.000Z',
  description: 'East facing. <b>Genuine</b> buyers only.',
  photos: [
    { id: PHOTO_ID, url: `/v1/listings/photos/${PHOTO_ID}`, isCover: true, kind: 'photo' as const, tag: null },
    { id: 'photo-2', url: '/v1/listings/photos/photo-2', isCover: false, kind: 'photo' as const, tag: null },
  ],
  video: { id: 'video-1', url: '/v1/listings/videos/video-1', contentType: 'video/mp4' as const },
  videoUrl: null,
  voiceOver: {
    id: 'voice-1',
    url: '/v1/listings/voice-overs/voice-1',
    contentType: 'audio/mp4' as const,
  },
  hasContactDetails: false,
};

async function renderQueue(item = ITEM) {
  const { fetchModerationQueue } = await import('../../../shared/api/listings.api');
  vi.mocked(fetchModerationQueue).mockResolvedValue([item]);
  render(<ListingModerationQueue />);
  // The card, not one of the photo strip's own list items.
  return (await screen.findByText(item.title)).closest('li') as HTMLElement;
}

describe('What a moderator sees before keeping a listing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the description as plain text, the photos, the video and the public page', async () => {
    const card = await renderQueue();

    // Text, never markup: a poster's "<b>" must not become HTML in the admin.
    expect(within(card).getByText('East facing. <b>Genuine</b> buyers only.')).toBeInTheDocument();

    const photos = within(card).getAllByRole('img');
    expect(photos.map((photo) => photo.getAttribute('alt'))).toEqual([
      'Photo 1 of 2, 3 BHK near Gokul Road (cover)',
      'Photo 2 of 2, 3 BHK near Gokul Road',
    ]);
    expect(photos[0]).toHaveAttribute('src', `/v1/listings/photos/${PHOTO_ID}?w=480`);

    expect(within(card).getByLabelText('3 BHK near Gokul Road, video')).toBeInTheDocument();
    expect(within(card).getByLabelText('3 BHK near Gokul Road, voice-over')).toBeInTheDocument();

    const link = within(card).getByRole('link', { name: /Open public page/i });
    expect(link).toHaveAttribute('href', '/properties/PROP-2026-000001');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    expect(within(card).queryByText(/Contact details in the text/i)).not.toBeInTheDocument();
  });

  it('flags a phone number or link in the text', async () => {
    const card = await renderQueue({ ...ITEM, hasContactDetails: true });

    expect(within(card).getByText(/Contact details in the text/i)).toBeInTheDocument();
  });

  it('says so when there is no description, photo or video', async () => {
    const card = await renderQueue({
      ...ITEM,
      description: '',
      photos: [],
      video: null,
      voiceOver: null,
    });

    expect(within(card).getByText(/No description/i)).toBeInTheDocument();
    expect(within(card).getByText(/No photos/i)).toBeInTheDocument();
    expect(within(card).queryByRole('img')).not.toBeInTheDocument();
    expect(within(card).queryByLabelText(/video|voice-over/)).not.toBeInTheDocument();
  });

  it('lets a long description be read in full', async () => {
    const user = userEvent.setup();
    const long = `${'Spacious rooms with good light. '.repeat(12)}Ends here.`;
    const card = await renderQueue({ ...ITEM, description: long });

    const text = within(card).getByText(long);
    const toggle = within(card).getByRole('button', { name: /Show all/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // jsdom has no layout, so the clamp class is the only sign it is cut short.
    expect(text).toHaveClass('line-clamp-3');
    await user.click(toggle);

    expect(text).not.toHaveClass('line-clamp-3');
    expect(within(card).getByRole('button', { name: /Show less/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('drops a listing that is no longer waiting, instead of offering Keep again', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockRejectedValue(
      new ApiError(404, 'That listing is no longer waiting for review. Refresh the queue.'),
    );

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Keep & pay/i }));

    expect(await screen.findByText(/no longer waiting for review/i)).toBeInTheDocument();
    expect(screen.queryByText('3 BHK near Gokul Road')).not.toBeInTheDocument();
  });
});
