import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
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
  removeListingPhotoByAdmin: vi.fn(),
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
  details: {
    id: 'listing-1',
    listingCode: 'PROP-2026-000001',
    title: '3 BHK near Gokul Road',
    purpose: 'sale' as const,
    propertyType: 'apartment' as const,
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    state: 'Karnataka',
    isAvailable: true,
    isVerified: false,
    publishedAt: null,
  },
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
    // It was the only card, so the queue loads again, and the server no longer has it.
    const { fetchModerationQueue } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue).mockResolvedValue([]);
    await user.click(screen.getByRole('button', { name: /Keep & pay/i }));

    expect(await screen.findByText(/no longer waiting for review/i)).toBeInTheDocument();
    expect(screen.queryByText('3 BHK near Gokul Road')).not.toBeInTheDocument();
    await waitFor(() => expect(fetchModerationQueue).toHaveBeenCalledTimes(2));
  });

  it('labels floor plans apart from photos, says what a photo shows, and links the YouTube video', async () => {
    const card = await renderQueue({
      ...ITEM,
      photos: [
        { ...ITEM.photos[0]!, tag: 'bedroom' },
        ITEM.photos[1]!,
        { id: 'plan-1', url: '/v1/listings/photos/plan-1', isCover: false, kind: 'floor_plan', tag: null },
      ],
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });

    expect(within(card).getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual([
      'Photo 1 of 2, 3 BHK near Gokul Road (cover)',
      'Photo 2 of 2, 3 BHK near Gokul Road',
      'Floor plan 1 of 1, 3 BHK near Gokul Road',
    ]);
    expect(within(card).getByText('Bedroom')).toBeInTheDocument();
    const youTube = within(card).getByRole('link', { name: /YouTube video/ });
    expect(youTube).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(youTube).toHaveAttribute('target', '_blank');
    expect(youTube).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('removes the cover with a reason the owner will see, and the next photo becomes the cover', async () => {
    const user = userEvent.setup();
    const { removeListingPhotoByAdmin } = await import('../../../shared/api/listings.api');
    vi.mocked(removeListingPhotoByAdmin).mockResolvedValue();
    const card = await renderQueue();

    const toggle = within(card).getByRole('button', { name: 'Remove photo 1' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const reason = within(card).getByLabelText(/Reason the owner will see/);
    expect(reason).toHaveAttribute('maxLength', '300');
    const confirm = within(card).getByRole('button', { name: 'Confirm removal' });

    await user.type(reason, 'ab');
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription(/leaves the listing at once/);
    await user.type(reason, 'c phone number on the wall');
    await user.click(confirm);

    expect(removeListingPhotoByAdmin).toHaveBeenCalledWith('listing-1', PHOTO_ID, 'abc phone number on the wall');
    await waitFor(() =>
      expect(within(card).getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual([
        'Photo 1 of 1, 3 BHK near Gokul Road (cover)',
      ]),
    );
    expect(within(card).queryByLabelText(/Reason the owner will see/)).not.toBeInTheDocument();
  });

  it('keeps the photo and says why when removing fails; Cancel puts focus back', async () => {
    const user = userEvent.setup();
    const { removeListingPhotoByAdmin } = await import('../../../shared/api/listings.api');
    vi.mocked(removeListingPhotoByAdmin).mockRejectedValue(new Error('Could not remove that photo.'));
    const card = await renderQueue();

    const toggle = within(card).getByRole('button', { name: 'Remove photo 2' });
    await user.click(toggle);
    await user.type(within(card).getByLabelText(/Reason the owner will see/), 'Blurry');
    await user.click(within(card).getByRole('button', { name: 'Confirm removal' }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Could not remove that photo.');
    expect(within(card).getAllByRole('img')).toHaveLength(2);
    await user.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(toggle).toHaveFocus();
  });

  it('says a removal happened, and takes focus there when the strip had nothing else', async () => {
    const user = userEvent.setup();
    const { removeListingPhotoByAdmin } = await import('../../../shared/api/listings.api');
    vi.mocked(removeListingPhotoByAdmin).mockResolvedValue();
    const card = await renderQueue({
      ...ITEM,
      photos: [
        ...ITEM.photos,
        { id: 'plan-1', url: '/v1/listings/photos/plan-1', isCover: false, kind: 'floor_plan', tag: null },
      ],
    });

    await user.click(within(card).getByRole('button', { name: 'Remove floor plan 1' }));
    await user.type(within(card).getByLabelText(/Reason the owner will see/), 'Not a floor plan');
    await user.click(within(card).getByRole('button', { name: 'Confirm removal' }));

    const status = await within(card).findByText('Floor plan removed.');
    expect(status).toHaveAttribute('role', 'status');
    await waitFor(() => expect(status).toHaveFocus());
    expect(within(card).queryByRole('button', { name: 'Remove floor plan 1' })).not.toBeInTheDocument();
  });

  it('removes the video and the voice-over, each with a reason the owner will see', async () => {
    const user = userEvent.setup();
    const { removeListingPhotoByAdmin } = await import('../../../shared/api/listings.api');
    vi.mocked(removeListingPhotoByAdmin).mockResolvedValue();
    const card = await renderQueue();

    await user.click(within(card).getByRole('button', { name: 'Remove video' }));
    await user.type(within(card).getByLabelText(/Reason the owner will see/), 'Shows another property');
    await user.click(within(card).getByRole('button', { name: 'Confirm removal' }));

    expect(removeListingPhotoByAdmin).toHaveBeenCalledWith('listing-1', 'video-1', 'Shows another property');
    const status = await within(card).findByText('Video removed.');
    expect(status).toHaveAttribute('role', 'status');
    // A frame later, and it would take the typing below if that began first.
    await waitFor(() => expect(status).toHaveFocus());
    expect(within(card).queryByLabelText('3 BHK near Gokul Road, video')).not.toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Remove voice-over' }));
    await user.type(within(card).getByLabelText(/Reason the owner will see/), 'Reads out a phone number');
    await user.click(within(card).getByRole('button', { name: 'Confirm removal' }));

    expect(removeListingPhotoByAdmin).toHaveBeenCalledWith('listing-1', 'voice-1', 'Reads out a phone number');
    await waitFor(() =>
      expect(within(card).queryByLabelText('3 BHK near Gokul Road, voice-over')).not.toBeInTheDocument(),
    );
    // The photos are untouched.
    expect(within(card).getAllByRole('img')).toHaveLength(2);
  });

  it('keeps the video and says why when removing it fails', async () => {
    const user = userEvent.setup();
    const { removeListingPhotoByAdmin } = await import('../../../shared/api/listings.api');
    vi.mocked(removeListingPhotoByAdmin).mockRejectedValue(new Error('Could not remove that video.'));
    const card = await renderQueue();

    const toggle = within(card).getByRole('button', { name: 'Remove video' });
    await user.click(toggle);
    await user.type(within(card).getByLabelText(/Reason the owner will see/), 'Blurry');
    await user.click(within(card).getByRole('button', { name: 'Confirm removal' }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Could not remove that video.');
    expect(within(card).getByLabelText('3 BHK near Gokul Road, video')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(toggle).toHaveFocus();
  });
});

describe('A listing that is hidden until it is approved', () => {
  const HIDDEN: ModerationQueueItem = { ...ITEM, status: 'pending_review' };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is not called live, has no public page to open, and is approved or rejected', async () => {
    const card = await renderQueue(HIDDEN);

    expect(within(card).getByText('Hidden until approved')).toBeInTheDocument();
    expect(within(card).queryByText('Live')).not.toBeInTheDocument();
    expect(within(card).queryByRole('link', { name: /Open public page/i })).not.toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Approve & pay' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Listings awaiting review' })).toBeInTheDocument();
    expect(screen.getByText(/1 to review · 1 hidden until you approve/)).toBeInTheDocument();
  });

  it('leaves a live listing as it was', async () => {
    const card = await renderQueue();

    expect(within(card).getByText('Live')).toBeInTheDocument();
    expect(within(card).queryByText('Hidden until approved')).not.toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Keep & pay' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Take down' })).toBeInTheDocument();
    expect(screen.queryByText(/hidden until you approve/)).not.toBeInTheDocument();
  });

  it.each([
    [{ paid: false, reason: 'no_referral_code' }, 'Approved and now live.'],
    [{ paid: true, points: 400, agentCode: 'AGT-1' }, /Approved and now live\. .*400.* credited to AGT-1\./],
    [{ paid: false, reason: 'agent_not_active' }, 'Approved and now live. No referral payout — agent not active.'],
  ])('says it is now live once approved (%o)', async (award, notice) => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockResolvedValue({ award } as never);
    await renderQueue(HIDDEN);

    await user.click(screen.getByRole('button', { name: 'Approve & pay' }));

    expect(await screen.findByText(notice)).toBeInTheDocument();
  });

  it('asks why it is being rejected, and says rejected', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockResolvedValue({ award: { paid: false } } as never);
    await renderQueue(HIDDEN);

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject this listing' });
    await user.type(within(dialog).getByLabelText(/reason the poster will see/i), 'Photos are of another house');
    await user.click(within(dialog).getByRole('button', { name: 'Reject listing' }));

    expect(
      await screen.findByText('Listing rejected. The reason has been recorded for the poster.'),
    ).toBeInTheDocument();
  });

  it('says both rules when there is nothing to review', async () => {
    const { fetchModerationQueue } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue).mockResolvedValue([]);
    render(<ListingModerationQueue />);

    expect(await screen.findByText('Everything has been reviewed.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Owners’ listings go live at once. Agents’ and builders’ wait here until you approve them.',
      ),
    ).toBeInTheDocument();
  });
});

describe('A queue longer than one load', () => {
  const next: ModerationQueueItem = { ...ITEM, id: 'listing-2', title: 'Plot near Keshwapur' };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function keepTheOnlyCard(secondLoad: ModerationQueueItem[]) {
    const user = userEvent.setup();
    const { fetchModerationQueue, moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue).mockResolvedValueOnce([ITEM]).mockResolvedValue(secondLoad);
    vi.mocked(moderateListing).mockResolvedValue({ award: { paid: false } } as never);
    render(<ListingModerationQueue />);
    await user.click(await screen.findByRole('button', { name: 'Keep & pay' }));
    return vi.mocked(fetchModerationQueue);
  }

  it('loads what is still waiting once the last card is decided', async () => {
    await keepTheOnlyCard([next]);

    expect(await screen.findByText('Plot near Keshwapur')).toBeInTheDocument();
    expect(screen.queryByText('Everything has been reviewed.')).not.toBeInTheDocument();
    expect(screen.getByText('Reviewed and kept.')).toBeInTheDocument();
  });

  it('says everything has been reviewed only after the server has nothing more', async () => {
    const load = await keepTheOnlyCard([]);

    expect(await screen.findByText('Everything has been reviewed.')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps the outcome on screen while it loads again, and does not call the queue clear', async () => {
    const user = userEvent.setup();
    const { fetchModerationQueue, moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue)
      .mockResolvedValueOnce([ITEM])
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(moderateListing).mockResolvedValue({ award: { paid: false } } as never);
    render(<ListingModerationQueue />);
    await user.click(await screen.findByRole('button', { name: 'Keep & pay' }));

    expect(await screen.findByText('Loading listings…')).toBeInTheDocument();
    expect(screen.getByText('Reviewed and kept.')).toBeInTheDocument();
    expect(screen.queryByText('Everything has been reviewed.')).not.toBeInTheDocument();
  });

  it('keeps the outcome and offers a retry when loading again fails', async () => {
    const user = userEvent.setup();
    const { fetchModerationQueue, moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue)
      .mockResolvedValueOnce([ITEM])
      .mockRejectedValueOnce(new Error('Could not load the moderation queue.'))
      .mockResolvedValue([next]);
    vi.mocked(moderateListing).mockResolvedValue({ award: { paid: false } } as never);
    render(<ListingModerationQueue />);
    await user.click(await screen.findByRole('button', { name: 'Keep & pay' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the moderation queue.');
    expect(screen.getByText('Reviewed and kept.')).toBeInTheDocument();
    expect(screen.queryByText('Everything has been reviewed.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Plot near Keshwapur')).toBeInTheDocument();
  });

  it.each([
    [100, true],
    [99, false],
  ])('with %i loaded, says more may be waiting: %s', async (count, more) => {
    const { fetchModerationQueue } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue).mockResolvedValue(
      // Bare cards: a hundred with media would only slow the test.
      Array.from({ length: count }, (_, at) => ({
        ...ITEM,
        id: `listing-${at}`,
        photos: [],
        video: null,
        voiceOver: null,
      })),
    );
    render(<ListingModerationQueue />);

    const line = await screen.findByText(/to review|left of the first/);
    expect(line).toHaveTextContent(more ? '100 left of the first 100 · more may be waiting' : '99 to review');
  });

  it('counts down truthfully as a full load is decided', async () => {
    const user = userEvent.setup();
    const { fetchModerationQueue, moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchModerationQueue).mockResolvedValue(
      Array.from({ length: 100 }, (_, at) => ({
        ...ITEM,
        id: `listing-${at}`,
        photos: [],
        video: null,
        voiceOver: null,
      })),
    );
    vi.mocked(moderateListing).mockResolvedValue({ award: { paid: false } } as never);
    render(<ListingModerationQueue />);
    await user.click((await screen.findAllByRole('button', { name: 'Keep & pay' }))[0]!);

    expect(await screen.findByText(/99 left of the first 100 · more may be waiting/)).toBeInTheDocument();
  });
});
