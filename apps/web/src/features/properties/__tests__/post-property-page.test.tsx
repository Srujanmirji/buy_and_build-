import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { PostPropertyPage } from '../routes/PostPropertyPage';
import * as listingsApi from '../../../shared/api/listings.api';
import * as geoApi from '../../../shared/api/geo.api';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
import { ApiError } from '../../../shared/api/problem';
import { EMPTY_DRAFT, newPgRoom, saveDraft } from '../post-property';

/**
 * The owner's post-property page end to end, with the server stubbed: what
 * happens signed out, what is sent, and what an owner sees afterwards.
 */
const READY = {
  ...EMPTY_DRAFT,
  role: 'owner' as const,
  propertyType: 'apartment' as const,
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15000',
  bedrooms: '2',
  area: '1050',
  title: '2 BHK flat for rent in Vidyanagar',
};

const LISTING = { id: 'l-1', listingCode: 'PROP-2026-000009', title: READY.title } as Listing;

/** From the photos step, on through amenities (already confirmed) to the review step. */
async function continueToReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: /Amenities and rules/ });
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: /Review and post/ });
}

function renderAt(step = '') {
  return render(
    <MemoryRouter initialEntries={[`/properties/post${step ? `?step=${step}` : ''}`]}>
      <PostPropertyPage />
    </MemoryRouter>,
  );
}

describe('posting a property', () => {
  beforeEach(() => {
    // jsdom has no object URLs; the previews only need a string.
    URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    URL.revokeObjectURL = vi.fn();
    localStorage.clear();
    clearSession();
    vi.spyOn(geoApi, 'lookupPincode').mockResolvedValue({
      pincode: '580029',
      district: 'Dharwad',
      state: 'Karnataka',
      isDeliverable: true,
      localities: ['Navanagar', 'Vidyanagar'],
    });
    vi.spyOn(listingsApi, 'startListingDraft').mockResolvedValue({ ...LISTING, status: 'draft' });
    vi.spyOn(listingsApi, 'updateListing').mockResolvedValue({ ...LISTING, status: 'draft' });
    vi.spyOn(listingsApi, 'publishListingDraft').mockResolvedValue(LISTING);
    vi.spyOn(listingsApi, 'fetchOwnListing').mockRejectedValue(new Error('No such listing'));
    vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue([]);
    vi.spyOn(listingsApi, 'deleteListing').mockResolvedValue();
    vi.spyOn(listingsApi, 'uploadListingPhoto').mockResolvedValue({ id: 'p', url: '/p', isCover: true, kind: 'photo' as const, tag: null });
    vi.spyOn(listingsApi, 'setListingCover').mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());

  test('the pincode offers its areas as suggestions for the locality', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, pincode: '', city: '', state: '', locality: '' });
    renderAt('location');

    await user.type(await screen.findByLabelText('Pincode'), '580029');

    const locality = screen.getByLabelText('Locality');
    await waitFor(() => expect(locality).toHaveAttribute('list', 'post-locality-options'));
    const options = [...document.querySelectorAll('#post-locality-options option')].map(
      (option) => (option as HTMLOptionElement).value,
    );
    expect(options).toEqual(['Navanagar', 'Vidyanagar']);
    expect(screen.getByText(/Areas in 580029 appear as you type/)).toBeInTheDocument();
  });

  test('signed out, the first step asks to sign in over the page, worded for posting', async () => {
    const user = userEvent.setup();
    saveDraft(READY);
    renderAt();

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('dialog', { name: 'Sign in to post your property' })).toHaveAttribute('open');
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  test('an agent is told the listing waits for approval, with no public link to share', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, role: 'agent', agentMandate: 'exclusive_agent', isOwner: true });
    vi.mocked(listingsApi.publishListingDraft).mockResolvedValue({ ...LISTING, status: 'pending_review' });
    renderAt('amenities');

    expect(screen.getByLabelText('The owner has authorised me to list this property.')).toBeChecked();
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    // An agent is not asked an owner's choices.
    await screen.findByRole('heading', { name: /Review and post/ });
    expect(screen.queryByLabelText('Agents may contact me')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument();
    expect(listingsApi.startListingDraft).toHaveBeenCalledWith(expect.objectContaining({ relationship: 'exclusive_agent' }));
    expect(screen.getByRole('link', { name: 'See your listings' })).toHaveAttribute('href', '/account/listings');
    expect(screen.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument();
  });

  test('changing what it is after later answers asks first', async () => {
    const user = userEvent.setup();
    saveDraft(READY);
    renderAt();

    await user.click(await screen.findByRole('radio', { name: 'Sell it' }));
    expect(screen.getByRole('dialog', { name: 'Change what you are listing?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep it as it was' }));
    expect(screen.getByRole('radio', { name: 'Rent it out' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Sell it' }));
    await user.click(screen.getByRole('button', { name: 'Change it' }));
    expect(screen.getByRole('radio', { name: 'Sell it' })).toBeChecked();
    expect(screen.getByRole('group', { name: /New or resale/ })).toBeInTheDocument();
  });

  test('posting sends an owner listing, then each photo in the order chosen', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const order: string[] = [];
    vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(async (_id, file) => {
      order.push(file.name);
      return { id: file.name, url: '/p', isCover: order.length === 1, kind: 'photo' as const, tag: null };
    });
    renderAt('photos');

    const picker = (await screen.findByLabelText(/^Photos/)) as HTMLInputElement;
    await user.upload(picker, [
      new File(['a'], 'front.png', { type: 'image/png' }),
      new File(['b'], 'kitchen.png', { type: 'image/png' }),
    ]);
    await user.click(screen.getByRole('button', { name: /Make cover/ }));
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(listingsApi.startListingDraft).toHaveBeenCalledWith(
      expect.objectContaining({ relationship: 'owner', purpose: 'rent', propertyType: 'apartment' }),
    );
    // The title goes up once; later saves leave an unchanged title out.
    expect(listingsApi.updateListing).toHaveBeenCalledWith(
      'l-1',
      expect.objectContaining({ monthlyRentPaise: 15_000_00, bedrooms: 2, title: READY.title }),
    );
    expect(listingsApi.publishListingDraft).toHaveBeenCalledWith('l-1');
    expect(order).toEqual(['kitchen.png', 'front.png']);
    expect(screen.getByRole('link', { name: 'See your listing' })).toHaveAttribute('href', '/properties/PROP-2026-000009');
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toBeNull();
  });

  test('a video and then a voice-over go up after the listing exists', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const sent: string[] = [];
    vi.spyOn(listingsApi, 'uploadListingVideo').mockImplementation(async (_id, file, _progress, media) => {
      sent.push(`${media}:${file.type}`);
      return { id: 'v', url: '/v', contentType: 'video/mp4' as const };
    });
    renderAt('photos');

    await user.upload((await screen.findByLabelText(/^Voice-over/)) as HTMLInputElement, [
      new File(['a'], 'talk.mp3', { type: 'audio/mpeg' }),
    ]);
    await user.upload(screen.getByLabelText(/^Video/) as HTMLInputElement, [
      new File(['v'], 'tour.mp4', { type: 'video/mp4' }),
    ]);
    expect(screen.getByLabelText('Your voice-over')).toBeInTheDocument();
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(sent).toEqual(['video:video/mp4', 'voice-over:audio/mpeg']);
  });

  test('a voice-over that is not audio the server takes is refused on the spot', async () => {
    const user = userEvent.setup({ applyAccept: false });
    signInAsBuyer();
    saveDraft(READY);
    renderAt('photos');

    const picker = (await screen.findByLabelText(/^Voice-over/)) as HTMLInputElement;
    await user.upload(picker, [new File(['a'], 'talk.wav', { type: 'audio/wav' })]);

    // Said under the voice-over picker, and tied to it.
    expect(picker).toHaveAccessibleDescription('Choose an MP3, M4A or WebM recording.');
    expect(screen.queryByLabelText('Your voice-over')).not.toBeInTheDocument();
  });

  test('each photo goes with what it shows, then the floor plans after the photos', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const sent: string[] = [];
    vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(async (_id, file, options) => {
      sent.push(`${file.name}:${options?.kind}:${options?.tag ?? '-'}`);
      return { id: file.name, url: '/p', isCover: false, kind: options?.kind ?? 'photo', tag: options?.tag ?? null };
    });
    renderAt('photos');

    await user.upload((await screen.findByLabelText(/^Floor plans/)) as HTMLInputElement, [
      new File(['f'], 'plan.png', { type: 'image/png' }),
    ]);
    await user.upload(screen.getByLabelText(/^Photos/) as HTMLInputElement, [
      new File(['a'], 'front.png', { type: 'image/png' }),
      new File(['b'], 'room.png', { type: 'image/png' }),
    ]);
    await user.selectOptions(screen.getByLabelText(/What’s in this photo, photo 2/), 'Bedroom');
    expect(screen.getByRole('list', { name: 'Floor plans you picked' })).toBeInTheDocument();
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(sent).toEqual(['front.png:photo:-', 'room.png:photo:bedroom', 'plan.png:floor_plan:-']);
  });

  test('a PG is offered tags for its rooms and no floor plans', async () => {
    signInAsBuyer();
    saveDraft({ ...READY, category: 'pg', propertyType: 'pg', pgFor: 'women', pgRooms: [{ ...newPgRoom('2'), rent: '8000' }] });
    renderAt('photos');

    expect(await screen.findByLabelText(/^Photos/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Floor plans/)).not.toBeInTheDocument();
  });

  test('a phone number in the description, or a link that is not YouTube, stops the photos step', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, description: 'Call 98450 12345 to visit', videoUrl: 'https://vimeo.com/1' });
    renderAt('photos');

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    expect(screen.getByLabelText(/^Description/)).toHaveAccessibleDescription(
      'Remove phone numbers, emails and links from the description; buyers reach you through Buy N Build.',
    );
    expect(screen.getByLabelText(/^YouTube link/)).toHaveAccessibleDescription(
      expect.stringContaining('Paste a YouTube link.'),
    );
    expect(listingsApi.updateListing).not.toHaveBeenCalled();
  });

  test('a description the server refuses on posting lands back on its field', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const message =
      'Remove phone numbers, emails and links from the description; buyers reach you through Buy N Build.';
    vi.mocked(listingsApi.publishListingDraft).mockRejectedValue(
      new ApiError(400, message, 'DESCRIPTION_HAS_CONTACT_DETAILS'),
    );
    renderAt('review');

    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: /Photos and a title/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Description/)).toHaveAccessibleDescription(message);
    await waitFor(() => expect(screen.getByLabelText(/^Description/)).toHaveFocus());
    // Stays on the photos step: nothing earlier is unfinished.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByRole('heading', { name: /Photos and a title/ })).toBeInTheDocument();
  });

  test('an old draft with a phone number in its description saves each step, and is fixed on the photos step', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const oldDescription = 'Lovely flat. Call 98450 12345.';
    saveDraft({ ...READY, serverId: 'd-1', serverKey: 'rent|owner' });
    vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue({
      listing: {
        id: 'd-1',
        listingCode: 'PROP-2026-000010',
        title: READY.title,
        description: oldDescription,
        purpose: 'rent',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Dharwad',
        state: 'Karnataka',
        pincode: '580029',
        monthlyRentPaise: 15_000_00,
        bedrooms: 2,
        builtUpAreaSqft: 1050,
        isVerified: false,
        isAvailable: false,
        publishedAt: null,
      },
      status: 'draft',
      relationship: 'owner',
    });
    vi.mocked(listingsApi.updateListing).mockResolvedValue({ ...LISTING, id: 'd-1', status: 'draft' });
    vi.mocked(listingsApi.publishListingDraft).mockResolvedValue({ ...LISTING, id: 'd-1' });
    renderAt();

    await waitFor(() => expect(listingsApi.fetchOwnListing).toHaveBeenCalledWith('d-1'));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Where is it/ })).toBeInTheDocument();
    const firstSave = vi.mocked(listingsApi.updateListing).mock.calls[0]![1];
    expect(firstSave).not.toHaveProperty('title');
    expect(firstSave).not.toHaveProperty('description');

    for (const heading of [/Property profile/, /Price and terms/, /Photos and a title/]) {
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    }
    const description = screen.getByLabelText(/^Description/);
    expect(description).toHaveValue(oldDescription);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(description).toHaveAccessibleDescription(expect.stringContaining('Remove phone numbers'));

    await user.clear(description);
    await user.type(description, 'Lovely flat near the park.');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Amenities and rules/ })).toBeInTheDocument();
    expect(listingsApi.updateListing).toHaveBeenLastCalledWith(
      'd-1',
      expect.objectContaining({ description: 'Lovely flat near the park.' }),
    );
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText('I own this property.'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));
    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(listingsApi.publishListingDraft).toHaveBeenCalledWith('d-1');
  });

  test('a photo that fails is offered again, and the listing stays posted', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    // The cover fails first time, so another photo arrives first and the server makes that the cover.
    vi.mocked(listingsApi.uploadListingPhoto)
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (_id, file) => ({ id: file.name, url: '/p', isCover: false, kind: 'photo' as const, tag: null }));
    renderAt('photos');

    await user.upload((await screen.findByLabelText(/^Photos/)) as HTMLInputElement, [
      new File(['a'], 'front.png', { type: 'image/png' }),
      new File(['b'], 'kitchen.png', { type: 'image/png' }),
    ]);
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('One photo did not upload.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByText('One photo did not upload.')).not.toBeInTheDocument());
    expect(listingsApi.publishListingDraft).toHaveBeenCalledTimes(1);
    // It was the owner's cover, so it is made the cover once it arrives.
    expect(listingsApi.setListingCover).toHaveBeenCalledTimes(1);
    expect(listingsApi.setListingCover).toHaveBeenCalledWith(LISTING.id, 'front.png');
  });

  test('a floor plan, the video and the voice-over that fail are retried as what they are, video first', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    vi.mocked(listingsApi.uploadListingPhoto).mockRejectedValueOnce(new Error('offline'));
    const sent: string[] = [];
    vi.spyOn(listingsApi, 'uploadListingVideo')
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (_id, _file, _progress, media) => {
        sent.push(media ?? 'video');
        return { id: 'v', url: '/v', contentType: 'video/mp4' as const };
      });
    renderAt('photos');

    await user.upload((await screen.findByLabelText(/^Floor plans/)) as HTMLInputElement, [
      new File(['f'], 'plan.png', { type: 'image/png' }),
    ]);
    await user.upload(screen.getByLabelText(/^Video/) as HTMLInputElement, [
      new File(['v'], 'tour.mp4', { type: 'video/mp4' }),
    ]);
    await user.upload(screen.getByLabelText(/^Voice-over/) as HTMLInputElement, [
      new File(['a'], 'talk.mp3', { type: 'audio/mpeg' }),
    ]);
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(sent).toEqual(['video', 'voice-over']));
    expect(vi.mocked(listingsApi.uploadListingPhoto).mock.calls.map(([, file, options]) => [file.name, options])).toEqual([
      ['plan.png', { kind: 'floor_plan', tag: null }],
      ['plan.png', { kind: 'floor_plan', tag: null }],
    ]);
    expect(listingsApi.setListingCover).not.toHaveBeenCalled();
  });

  test('a description the server would refuse is kept back from step saves, even on a new draft', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, description: 'Lovely flat. Call 98450 12345.' });
    renderAt();

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(listingsApi.updateListing).toHaveBeenCalledTimes(1));
    expect(vi.mocked(listingsApi.updateListing).mock.calls[0]![1]).not.toHaveProperty('description');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('the review step sends visits and the owner\'s choices, then posts', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    renderAt('review');

    await user.click(await screen.findByRole('radio', { name: 'Weekdays' }));
    await user.click(screen.getByLabelText('Any time of day'));
    await user.type(screen.getByLabelText('From'), '10:00');
    await user.type(screen.getByLabelText('To'), '18:00');
    await user.click(screen.getByLabelText('Agents may contact me'));
    await user.click(screen.getByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(listingsApi.updateListing).toHaveBeenLastCalledWith(
      'l-1',
      expect.objectContaining({
        visitAvailability: { days: 'weekdays', allDay: false, from: '10:00', to: '18:00' },
        shareWithAgents: false,
        noBrokerResponses: true,
      }),
    );
    expect(screen.getByLabelText(/Listing strength/)).toBeInTheDocument();
  });

  test('visit times out of order stop the review step, on the field', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true, visitDays: 'weekdays', visitAllDay: false, visitFrom: '18:00', visitTo: '10:00' });
    renderAt('review');

    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(screen.getByLabelText('To')).toHaveAccessibleDescription('The end time must be after the start time.');
    expect(listingsApi.publishListingDraft).not.toHaveBeenCalled();
  });

  test('a second number the server says is the poster\'s own lands back on its field', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true, secondaryPhone: '9845012345' });
    const message = 'Give a different number from the one you sign in with';
    vi.mocked(listingsApi.updateListing).mockRejectedValueOnce(new ApiError(400, message, 'SECONDARY_PHONE_IS_YOURS'));
    renderAt('review');

    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    const phone = await screen.findByLabelText(/Second contact number/);
    await waitFor(() => expect(phone).toHaveAccessibleDescription(expect.stringContaining(message)));
    await waitFor(() => expect(phone).toHaveFocus());
    expect(listingsApi.publishListingDraft).not.toHaveBeenCalled();
  });

  test('a commercial space must say which kind it is, on the field', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, category: 'commercial', propertyType: 'commercial_office', bedrooms: '' });
    renderAt();

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    const kinds = screen.getByRole('group', { name: /What kind of office is it/ });
    expect(kinds).toHaveAccessibleDescription('Choose which kind it is, so the right buyers find it.');
    expect(kinds).not.toHaveTextContent('(optional)');
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Ready to move office space' })).toHaveFocus());
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  test('half-typed visit times are held back when an earlier step is saved', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, visitDays: 'weekdays', visitAllDay: false, visitFrom: '10:00', secondaryPhone: '12345' });
    renderAt();

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(listingsApi.updateListing).toHaveBeenCalledTimes(1));
    const saved = vi.mocked(listingsApi.updateListing).mock.calls[0]![1];
    expect(saved.visitAvailability).toBeNull();
    expect(saved.secondaryPhone).toBeNull();
    expect(await screen.findByRole('heading', { name: /Where is it/ })).toBeInTheDocument();
  });

  test('nothing is sent until the owner says it is theirs', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft(READY);
    renderAt('amenities');

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Confirm that you own this property.')).toBeInTheDocument();
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
    expect(listingsApi.publishListingDraft).not.toHaveBeenCalled();
  });

  test('a step is saved to the account before moving on, and stays put if saving fails', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft(READY);
    vi.mocked(listingsApi.updateListing).mockRejectedValueOnce(new Error('Could not save your answers.'));
    renderAt();

    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your answers.');
    expect(screen.getByRole('heading', { name: /What are you listing/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Where is it/ })).toBeInTheDocument();
    // One draft, not one per attempt.
    expect(listingsApi.startListingDraft).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Saved to your account as you go/)).toBeInTheDocument();
  });

  test('the details lead to the price and its terms; a PG, priced by the room, is asked its charges there', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft(READY);
    const { unmount } = renderAt('details');

    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Price and terms/ })).toBeInTheDocument();
    expect(screen.getByText('Step 4 of 7')).toBeInTheDocument();
    expect(screen.getByLabelText(/Monthly rent/)).toHaveValue('15000');
    unmount();

    saveDraft({
      ...READY,
      category: 'pg',
      propertyType: 'pg',
      pgFor: 'women',
      pgRooms: [{ ...newPgRoom('2'), rent: '8000' }],
    });
    renderAt('details');

    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Price and terms/ })).toBeInTheDocument();
    expect(screen.getByText('Step 4 of 7')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Rent includes/ })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Monthly rent/)).not.toBeInTheDocument();
  });

  test('a draft started on another device is offered, and opens with its answers', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.mocked(listingsApi.fetchMyListings).mockResolvedValue([
      { ...LISTING, id: 'd-1', status: 'draft', title: '3 BHK villa in Gokul Road' } as Listing,
    ]);
    vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue({
      listing: {
        id: 'd-1',
        listingCode: 'PROP-2026-000010',
        title: '3 BHK villa in Gokul Road',
        purpose: 'sale',
        propertyType: 'villa',
        localityPublic: 'Gokul Road',
        city: 'Hubballi',
        state: 'Karnataka',
        pincode: '580030',
        isVerified: false,
        isAvailable: false,
        publishedAt: null,
      },
      status: 'draft',
      relationship: 'owner',
      unitNoPrivate: '27',
    });
    renderAt();

    expect(await screen.findByText(/Continue where you left off/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue it' }));

    await waitFor(() => expect(listingsApi.fetchOwnListing).toHaveBeenCalledWith('d-1'));
    expect(await screen.findByRole('radio', { name: 'Villa' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Sell it' })).toBeChecked();
    expect(screen.queryByText(/Continue where you left off/)).not.toBeInTheDocument();
  });
});
