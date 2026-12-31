import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { PostPropertyPage } from '../routes/PostPropertyPage';
import * as listingsApi from '../../../shared/api/listings.api';
import * as geoApi from '../../../shared/api/geo.api';
import * as referralApi from '../../../shared/api/referral.api';
import * as otpApi from '../../../shared/api/otp-auth.api';
import { setStoredPlace } from '../../../shared/stores/location.store';
import { clearSession, setSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
import { ApiError } from '../../../shared/api/problem';
import { EMPTY_DRAFT, newPgRoom } from '@buybuild/utils/listing-form/post-property';
import { saveDraft } from '../post-draft-storage';
import { useDraftPhotos } from '../use-draft-photos';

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

/** A draft already on the server, as a resumed one is: photos go up to it as they are picked. */
function onServerDraft(listing: Record<string, unknown> = {}) {
  saveDraft({ ...READY, isOwner: true, serverId: 'd-1', serverKey: 'rent|owner' });
  vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue({
    listing: {
      id: 'd-1',
      listingCode: 'PROP-2026-000010',
      title: READY.title,
      description: '',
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
      ...listing,
    },
    status: 'draft',
    relationship: 'owner',
  });
}

/** Each upload as its file's name, what it is and its tag; the server's id is the file's name. */
function recordUploads(isCover: (count: number) => boolean = () => false) {
  const sent: string[] = [];
  vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(async (_id, file, options) => {
    sent.push(`${file.name}:${options?.kind}:${options?.tag ?? '-'}`);
    return { id: file.name, url: '/p', isCover: isCover(sent.length), kind: options?.kind ?? 'photo', tag: options?.tag ?? null };
  });
  return sent;
}

const png = (name: string) => new File([name], name, { type: 'image/png' });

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
    vi.spyOn(window, 'confirm').mockReturnValue(true);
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
    vi.spyOn(listingsApi, 'setListingPhotoTag').mockResolvedValue();
    vi.spyOn(listingsApi, 'deleteListingPhoto').mockResolvedValue();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
  });
  afterEach(() => vi.restoreAllMocks());

  test('opened by post again, shows what staff said and that the photos stay behind', async () => {
    signInAsBuyer();
    saveDraft(READY);
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/properties/post', state: { postAgain: { listingCode: 'PROP-OLD', reason: 'Photos were blurry.' } } },
        ]}
      >
        <PostPropertyPage />
      </MemoryRouter>,
    );

    const region = await screen.findByRole('region', { name: 'Posting again' });
    expect(within(region).getByText(/posting PROP-OLD again/)).toBeInTheDocument();
    expect(within(region).getByText(/photos stay with the old listing/)).toBeInTheDocument();
    expect(within(region).getByText(/Photos were blurry\./)).toBeInTheDocument();
  });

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

  test('a new listing is stored under the city people know, not the postal district', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, pincode: '', city: '', state: '' });
    const noida = { district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', isDeliverable: true, localities: [] };
    vi.mocked(geoApi.lookupPincode).mockImplementation(async (pincode) =>
      pincode === '201301' ? { ...noida, pincode, city: 'Noida' } : { ...noida, pincode },
    );
    renderAt('location');

    const pincode = await screen.findByLabelText('Pincode');
    await user.type(pincode, '201301');
    expect(await screen.findByText('Noida, Uttar Pradesh')).toBeInTheDocument();

    // Where the server cannot tell the town, the district is shown rather than a guess.
    await user.clear(pincode);
    await user.type(pincode, '203207');
    expect(await screen.findByText('Gautam Buddha Nagar, Uttar Pradesh')).toBeInTheDocument();
  });

  test('the city chosen in the header names a pincode in the same postal area, and only a chosen one', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, pincode: '', city: '', state: '' });
    vi.mocked(geoApi.lookupPincode).mockImplementation(async (pincode, city) => ({
      pincode,
      district: 'Medchal Malkajgiri',
      ...(city ? { city } : {}),
      state: 'Telangana',
      isDeliverable: true,
      localities: ['Kukatpally'],
    }));
    renderAt('location');
    const pincode = await screen.findByLabelText('Pincode');

    // Nobody chose the starting place, so it says nothing about 580114.
    await user.type(pincode, '580114');
    expect(await screen.findByText('Medchal Malkajgiri, Telangana')).toBeInTheDocument();
    expect(geoApi.lookupPincode).toHaveBeenLastCalledWith('580114', undefined);

    setStoredPlace({
      pincode: '500001',
      district: 'Hyderabad',
      city: 'Hyderabad',
      state: 'Telangana',
      latitude: null,
      longitude: null,
      isDeliverable: true,
    });
    await user.clear(pincode);
    await user.type(pincode, '500072');
    expect(await screen.findByText('Hyderabad, Telangana')).toBeInTheDocument();
    expect(geoApi.lookupPincode).toHaveBeenLastCalledWith('500072', 'Hyderabad');

    // A town elsewhere in the district is not in the city.
    await user.clear(pincode);
    await user.type(pincode, '501401');
    expect(await screen.findByText('Medchal Malkajgiri, Telangana')).toBeInTheDocument();
    expect(geoApi.lookupPincode).toHaveBeenLastCalledWith('501401', undefined);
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
    // The draft exists by now, so the owner's letter can go up before posting.
    expect(await screen.findByText('Authorisation letter')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument();
    expect(listingsApi.startListingDraft).toHaveBeenCalledWith(expect.objectContaining({ relationship: 'exclusive_agent' }));
    expect(screen.getByRole('link', { name: 'See your listings' })).toHaveAttribute('href', '/account/listings');
    expect(screen.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument();
  });

  test('the agent portal opens the form with the builder role chosen, and asks for no owner letter yet', async () => {
    signInAsBuyer();
    render(
      <MemoryRouter initialEntries={['/properties/post?role=builder']}>
        <PostPropertyPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('radio', { name: 'Builder' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Agent' })).not.toBeChecked();
    expect(screen.queryByText('Authorisation letter')).not.toBeInTheDocument();
  });

  test('the role from the agent portal never replaces the role of a draft already on the server', async () => {
    saveDraft({ ...READY, isOwner: true, serverId: 'd-1', serverKey: 'rent|owner' });
    render(
      <MemoryRouter initialEntries={['/properties/post?role=agent']}>
        <PostPropertyPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('radio', { name: 'Owner' })).toBeChecked();
  });

  test('an agent can quote a referral code, which is checked and sent when the draft starts', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(referralApi, 'checkReferralCode').mockResolvedValue({ isUsable: true, agentName: 'Raj Kumar' });
    saveDraft({ ...READY, role: 'agent', agentMandate: 'authorized_agent' });
    renderAt();

    await user.type(await screen.findByLabelText(/Referral code/), 'raj8412');
    await user.tab();
    expect(await screen.findByText(/Referred by Raj Kumar/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(listingsApi.startListingDraft).toHaveBeenCalledWith(
        expect.objectContaining({ relationship: 'authorized_agent', referralCode: 'RAJ8412' }),
      ),
    );
    expect(referralApi.checkReferralCode).toHaveBeenCalledWith('RAJ8412');
  });

  test('a referral code of the wrong shape is refused before anything is saved', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(referralApi, 'checkReferralCode').mockResolvedValue({ isUsable: false, reason: 'unknown_code' });
    saveDraft({ ...READY, role: 'agent', agentMandate: 'authorized_agent', referralCode: 'BNB-RAJ-8412' });
    renderAt();

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    expect(await screen.findByText(/4 to 16 letters and numbers/)).toBeInTheDocument();
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  test('a referral code the server refuses holds Continue until it is changed', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(referralApi, 'checkReferralCode').mockResolvedValue({ isUsable: false, reason: 'unknown_code' });
    saveDraft({ ...READY, role: 'agent', agentMandate: 'authorized_agent' });
    renderAt();

    await user.type(await screen.findByLabelText(/Referral code/), 'zzzz9999');
    await user.tab();
    expect(await screen.findByText(/do not recognise that referral code/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText(/Change or clear the referral code/)).toBeInTheDocument();
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  test('an owner is never asked for a referral code', async () => {
    saveDraft(READY);
    renderAt();

    await screen.findByRole('radio', { name: 'Owner' });
    expect(screen.queryByLabelText(/Referral code/)).not.toBeInTheDocument();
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

  test('each photo and floor plan goes up to the draft as it is picked, in order, and a later tag is saved', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const sent = recordUploads((count) => count === 2);
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Floor plans/), [png('plan.png')]);
    await user.upload(screen.getByLabelText(/^Photos/), [png('front.png'), png('room.png')]);

    const photos = screen.getByRole('list', { name: 'Photos you picked' });
    await waitFor(() => expect(within(photos).getAllByText('Uploaded')).toHaveLength(2));
    expect(sent).toEqual(['plan.png:floor_plan:-', 'front.png:photo:-', 'room.png:photo:-']);
    expect(listingsApi.uploadListingPhoto).toHaveBeenCalledWith('d-1', expect.any(File), expect.anything());
    // The first photo picked arrived first, so the server made it the cover already.
    expect(listingsApi.setListingCover).not.toHaveBeenCalled();
    expect(screen.getByText('All 2 uploaded.')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/What’s in this photo, photo 2/), 'Bedroom');
    expect(listingsApi.setListingPhotoTag).toHaveBeenCalledWith('d-1', 'room.png', 'bedroom');
  });

  test('a tag the server refuses is put back, and the owner is told', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    recordUploads();
    vi.mocked(listingsApi.setListingPhotoTag).mockRejectedValue(new Error('Could not save what this photo shows.'));
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png')]);
    await screen.findByText('Uploaded');
    const tag = screen.getByLabelText(/What’s in this photo, photo 1/);
    await user.selectOptions(tag, 'Bedroom');

    expect(await screen.findByText('Could not save what this photo shows.')).toBeInTheDocument();
    await waitFor(() => expect(tag).toHaveValue(''));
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

  test('a phone number in the landmark or directions stops the location step', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, landmark: 'Opp. temple, call 98450 12345', directions: 'Mail rahul at gmail dot com' });
    renderAt('location');

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    expect(screen.getByLabelText(/^Landmark/)).toHaveAccessibleDescription(
      'Remove phone numbers, emails and links from the landmark; buyers reach you through Buy N Build.',
    );
    expect(screen.getByLabelText(/^Directions for visitors/)).toHaveAccessibleDescription(
      'Remove phone numbers, emails and links from the directions; buyers reach you through Buy N Build.',
    );
    expect(listingsApi.updateListing).not.toHaveBeenCalled();
  });

  test('a landmark the server refuses on posting lands back on its field, on the location step', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const message = 'Remove phone numbers, emails and links from the landmark; buyers reach you through Buy N Build.';
    vi.mocked(listingsApi.publishListingDraft).mockRejectedValue(new ApiError(400, message, 'LANDMARK_HAS_CONTACT_DETAILS'));
    renderAt('review');

    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: /Where is it/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Landmark/)).toHaveAccessibleDescription(message);
    await waitFor(() => expect(screen.getByLabelText(/^Landmark/)).toHaveFocus());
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

    // The account's copy has been read, and is the one kept here now.
    await waitFor(() => expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toContain(oldDescription));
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

  test('a photo that fails says so with a Retry, holds Continue, and is made the cover once it arrives', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    // The cover fails first time, so another photo arrives first and the server makes that the cover.
    vi.mocked(listingsApi.uploadListingPhoto)
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (_id, file) => ({
        id: file.name,
        url: '/p',
        isCover: file.name === 'kitchen.png',
        kind: 'photo' as const,
        tag: null,
      }));
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png'), png('kitchen.png')]);
    expect(await screen.findByText('Did not upload')).toBeInTheDocument();
    expect(screen.getByText('1 did not upload. Retry, or remove it to go on.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('A photo did not upload.');
    expect(screen.getByRole('heading', { name: /Photos and a title/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Retry\s?photo 1$/ }));
    // Retry goes away once clicked, so focus lands on the photo's Remove, not the page.
    await waitFor(() => expect(screen.getByRole('button', { name: /^Remove\s?photo 1$/ })).toHaveFocus());
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2));
    // Up now, so the hold no longer says otherwise.
    await waitFor(() => expect(screen.queryByText(/A photo did not upload\./)).not.toBeInTheDocument());
    // It was the owner's cover, so it is made the cover once it arrives.
    await waitFor(() => expect(listingsApi.setListingCover).toHaveBeenCalledWith('d-1', 'front.png'));
    expect(listingsApi.setListingCover).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Amenities and rules/ })).toBeInTheDocument();
  });

  test('a photo that cannot be read says why and offers only Remove', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const reason = 'That photo could not be read. Try another one.';
    vi.mocked(listingsApi.uploadListingPhoto).mockRejectedValue(new ApiError(400, reason, 'IMAGE_UNREADABLE'));
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png')]);

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Retry/ })).not.toBeInTheDocument();
    expect(screen.getByText('1 did not upload. Remove it to go on.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('A photo did not upload. Remove it to go on.')).toBeInTheDocument();
    expect(screen.queryByText('Cover')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Remove\s?photo 1$/ }));
    await waitFor(() => expect(screen.queryByText(reason)).not.toBeInTheDocument());
    // Removed, so nothing holds the step any more.
    await waitFor(() => expect(screen.queryByText(/A photo did not upload\./)).not.toBeInTheDocument());
  });

  test('a photo that cannot go up is only removed: no cover, no room, and no broken picture', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    vi.mocked(listingsApi.uploadListingPhoto)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new ApiError(400, 'That photo could not be read.', 'IMAGE_UNREADABLE'));
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png'), png('kitchen.png')]);
    await screen.findByText('That photo could not be read.');

    // The first may still go up, so it keeps its choices.
    expect(screen.getByLabelText(/photo 1$/, { selector: 'select' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/photo 2$/, { selector: 'select' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Make cover/ })).not.toBeInTheDocument();

    fireEvent.error(screen.getByRole('img', { name: 'Photo 2' }));
    expect(screen.queryByRole('img', { name: 'Photo 2' })).not.toBeInTheDocument();
    expect(screen.getByText('No preview')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Photo 1' })).toBeInTheDocument();
  });

  test('the hold stops naming Retry once the only photo offered it is removed', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    vi.mocked(listingsApi.uploadListingPhoto)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new ApiError(400, 'That photo could not be read.', 'IMAGE_UNREADABLE'));
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png'), png('kitchen.png')]);
    expect(await screen.findByText('2 did not upload. Retry, or remove them to go on.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('A photo did not upload. Retry it, or remove it, to go on.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Remove\s?photo 1$/ }));
    expect(await screen.findByText('A photo did not upload. Remove it to go on.')).toBeInTheDocument();
  });

  test('Continue waits while a photo is still uploading', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    let arrive = () => undefined as void;
    vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(
      (_id, file) =>
        new Promise((resolve) => {
          arrive = () => resolve({ id: file.name, url: '/p', isCover: true, kind: 'photo' as const, tag: null });
        }),
    );
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png')]);
    expect(await screen.findByText('Uploading…')).toBeInTheDocument();
    expect(screen.getByText('Uploading: 0 of 1 uploaded.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your photos are still uploading.');
    expect(screen.getByRole('heading', { name: /Photos and a title/ })).toBeInTheDocument();

    arrive();
    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: /Amenities and rules/ })).toBeInTheDocument();
  });

  test('Remove takes the photo off the draft, then focus moves to the next Remove, or the picker', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    recordUploads((count) => count === 1);
    renderAt('photos');

    const picker = await screen.findByLabelText(/^Photos/);
    await user.upload(picker, [png('front.png'), png('kitchen.png')]);
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2));

    await user.click(screen.getByRole('button', { name: /^Remove\s?photo 1$/ }));
    expect(listingsApi.deleteListingPhoto).toHaveBeenCalledWith('d-1', 'front.png');
    await waitFor(() =>
      expect(within(screen.getByRole('list', { name: 'Photos you picked' })).getAllByRole('listitem')).toHaveLength(1),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /^Remove\s?photo 1$/ })).toHaveFocus());
    // The cover went, so the one left is made the cover.
    await waitFor(() => expect(listingsApi.setListingCover).toHaveBeenCalledWith('d-1', 'kitchen.png'));

    await user.click(screen.getByRole('button', { name: /^Remove\s?photo 1$/ }));
    expect(listingsApi.deleteListingPhoto).toHaveBeenLastCalledWith('d-1', 'kitchen.png');
    await waitFor(() => expect(picker).toHaveFocus());
    expect(screen.queryByRole('list', { name: 'Photos you picked' })).not.toBeInTheDocument();
  });

  test('a Remove the server refuses keeps the photo, says why, and keeps focus on it', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    recordUploads((count) => count === 1);
    vi.mocked(listingsApi.deleteListingPhoto).mockRejectedValue(new Error('Could not remove that photo.'));
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png')]);
    await screen.findByText('Uploaded');
    await user.click(screen.getByRole('button', { name: /^Remove\s?photo 1$/ }));

    expect(await screen.findByText('Could not remove that photo.')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Photos you picked' })).getAllByRole('listitem')).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole('button', { name: /^Remove\s?photo 1$/ })).toHaveFocus());
  });

  test('Make cover makes it the draft\'s cover, moves it first, and keeps focus on it', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    recordUploads((count) => count === 1);
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png'), png('kitchen.png')]);
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: /Make cover, photo 2/ }));

    expect(listingsApi.setListingCover).toHaveBeenCalledWith('d-1', 'kitchen.png');
    await waitFor(() => expect(screen.getByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', 'blob:kitchen.png'));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Remove\s?photo 1$/ })).toHaveFocus());
  });

  test('a photo removed, or tagged, while it is uploading is deleted, or tagged, once it arrives', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const arrivals: (() => void)[] = [];
    vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(
      (_id, file) =>
        new Promise((resolve) => {
          arrivals.push(() => resolve({ id: file.name, url: '/p', isCover: false, kind: 'photo' as const, tag: null }));
        }),
    );
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Photos/), [png('front.png'), png('kitchen.png')]);
    await waitFor(() => expect(arrivals).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: /^Remove\s?photo 1$/ }));
    await user.selectOptions(screen.getByLabelText(/What’s in this photo, photo 1/), 'Kitchen');
    expect(listingsApi.deleteListingPhoto).not.toHaveBeenCalled();

    arrivals[0]!();
    await waitFor(() => expect(listingsApi.deleteListingPhoto).toHaveBeenCalledWith('d-1', 'front.png'));
    await waitFor(() => expect(arrivals).toHaveLength(2));
    arrivals[1]!();
    await waitFor(() => expect(listingsApi.setListingPhotoTag).toHaveBeenCalledWith('d-1', 'kitchen.png', 'kitchen'));
    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Photo/ })).toHaveLength(1);
  });

  test('a saved draft opens with the photos already on it', async () => {
    signInAsBuyer();
    onServerDraft();
    vi.mocked(listingsApi.fetchListingPhotos).mockResolvedValue([
      { id: 's-1', url: '/v1/listings/photos/s-1', isCover: true, kind: 'photo', tag: 'kitchen', removedReason: null },
      { id: 's-2', url: '/v1/listings/photos/s-2', isCover: false, kind: 'photo', tag: null, removedReason: 'Blurry' },
      { id: 's-3', url: '/v1/listings/photos/s-3', isCover: false, kind: 'floor_plan', tag: null, removedReason: null },
    ]);
    renderAt('photos');

    expect(await screen.findByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', '/v1/listings/photos/s-1');
    expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1');
    expect(screen.getAllByRole('img', { name: /^Photo/ })).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Floor plan 1' })).toBeInTheDocument();
    expect(screen.getByLabelText(/What’s in this photo, photo 1/)).toHaveValue('kitchen');
    expect(listingsApi.uploadListingPhoto).not.toHaveBeenCalled();
  });

  test('a draft restarted by a change of role sends this visit\'s photos again, and asks for the rest', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    vi.mocked(listingsApi.fetchListingPhotos).mockResolvedValue([
      { id: 's-1', url: '/v1/listings/photos/s-1', isCover: true, kind: 'photo', tag: null, removedReason: null },
    ]);
    const uploads: string[] = [];
    vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(async (id, file) => {
      uploads.push(`${id}:${file.name}`);
      return { id: `${id}-${file.name}`, url: '/p', isCover: false, kind: 'photo' as const, tag: null };
    });
    renderAt('photos');

    await screen.findByRole('img', { name: 'Photo 1' });
    await user.upload(screen.getByLabelText(/^Photos\s*\(optional/), [png('front.png')]);
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2));

    await user.click(screen.getByRole('button', { name: /^Edit\s?What are you listing/ }));
    await user.click(await screen.findByRole('radio', { name: 'Agent' }));
    await user.click(screen.getByRole('radio', { name: 'Exclusive mandate' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: /Where is it/ })).toBeInTheDocument();
    expect(listingsApi.deleteListing).toHaveBeenCalledWith('d-1');
    await waitFor(() => expect(uploads).toEqual(['d-1:front.png', 'l-1:front.png']));

    for (const heading of [/Property profile/, /Price and terms/, /Photos and a title/]) {
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText(/One photo from your saved listing could not be kept when it changed\. Add it again\./)).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Photo/ })).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', 'blob:front.png');
  });

  test('a video and a voice-over that fail are retried as what they are, video first', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const sent: string[] = [];
    vi.spyOn(listingsApi, 'uploadListingVideo')
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (_id, _file, _progress, media) => {
        sent.push(media ?? 'video');
        return { id: 'v', url: '/v', contentType: 'video/mp4' as const };
      });
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Video/), [new File(['v'], 'tour.mp4', { type: 'video/mp4' })]);
    await user.upload(screen.getByLabelText(/^Voice-over/), [new File(['a'], 'talk.mp3', { type: 'audio/mpeg' })]);
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(sent).toEqual(['video', 'voice-over']));
    expect(listingsApi.uploadListingPhoto).not.toHaveBeenCalled();
  });

  test('a video that cannot be read keeps its reason, and Try again sends only the voice-over', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const reason = 'That file could not be read. Save a new copy of it and send that one.';
    const upload = vi
      .spyOn(listingsApi, 'uploadListingVideo')
      .mockRejectedValueOnce(new ApiError(400, reason, 'MEDIA_UNREADABLE'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ id: 'v', url: '/v', contentType: 'video/mp4' as const });
    renderAt('photos');

    await user.upload(await screen.findByLabelText(/^Video/), [new File(['v'], 'tour.mp4', { type: 'video/mp4' })]);
    await user.upload(screen.getByLabelText(/^Voice-over/), [new File(['a'], 'talk.mp3', { type: 'audio/mpeg' })]);
    await continueToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByText(`The video did not upload. ${reason}`)).toBeInTheDocument();
    expect(screen.getByText('The voice-over did not upload.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByText('The voice-over did not upload.')).not.toBeInTheDocument());
    expect(upload.mock.calls.map((call) => call[3])).toEqual(['video', 'voice-over', 'voice-over']);
    expect(screen.getByText(`The video did not upload. ${reason}`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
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
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Villa' })).toBeChecked());
    expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1');
    expect(screen.getByRole('radio', { name: 'Sell it' })).toBeChecked();
    expect(screen.queryByText(/Continue where you left off/)).not.toBeInTheDocument();
  });

  const storedDraft = () => JSON.parse(localStorage.getItem('buybuild_owner_listing_draft_v1')!) as { serverId: string };
  const unsentMark = () => localStorage.getItem('buybuild_owner_listing_unsent_v1');

  test.each([
    ['the connection is lost', new TypeError('Failed to fetch')],
    ['the service is down', new ApiError(503, 'Service unavailable')],
  ])('keeps the saved draft and holds Continue while %s', async (_name, failure) => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValueOnce(failure);
    renderAt();

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not open your saved listing.');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(storedDraft().serverId).toBe('d-1');

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: /Where is it/ });
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  test('a session that ended does not hold Continue, the way back to sign-in', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, serverId: 'd-1', serverKey: 'rent|owner' });
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValue(
      new ApiError(401, 'Your session has expired. Sign in again.', 'SESSION_INVALID'),
    );
    renderAt();
    await screen.findByRole('alert');

    // What the root does when the server refuses the session.
    act(() => clearSession({ keepSellerDraft: true }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('dialog', { name: 'Sign in to post your property' })).toHaveAttribute('open');
  });

  test('forgets a draft the server says is gone', async () => {
    signInAsBuyer();
    saveDraft({ ...READY, serverId: 'd-1', serverKey: 'rent|owner' });
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValue(new ApiError(404, 'No such listing'));
    renderAt();

    await waitFor(() => expect(storedDraft().serverId).toBe(''));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  test('a draft link that cannot be opened says so, and a new one can be started instead', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValue(new ApiError(503, 'Service unavailable'));
    render(
      <MemoryRouter initialEntries={['/properties/post?draft=d-9']}>
        <PostPropertyPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not open your saved listing.');
    await user.click(screen.getByRole('button', { name: 'Start a new one' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  test('a link to a draft that is gone says so', async () => {
    signInAsBuyer();
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValue(new ApiError(404, 'No such listing'));
    render(
      <MemoryRouter initialEntries={['/properties/post?draft=d-9']}>
        <PostPropertyPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not find that saved listing.');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  test('a reload keeps what was typed since the last Continue', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const first = renderAt('photos');
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.clear(screen.getByLabelText('Listing title'));
    await user.type(screen.getByLabelText('Listing title'), 'Sunny flat near the park');
    first.unmount();
    vi.mocked(listingsApi.fetchListingPhotos).mockClear();

    renderAt('photos');

    // The photos are asked for once the server copy has been read.
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    expect(screen.getByLabelText('Listing title')).toHaveValue('Sunny flat near the park');
  });

  test('once Continue has saved the answers, a reload takes the server copy again', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const first = renderAt('photos');
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.type(screen.getByLabelText('Listing title'), ' today');
    expect(unsentMark()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: /Amenities and rules/ });
    expect(unsentMark()).toBeNull();
    first.unmount();

    // Since changed on another device.
    onServerDraft({ title: 'Changed on the phone' });
    renderAt('photos');

    await waitFor(() => expect(screen.getByLabelText('Listing title')).toHaveValue('Changed on the phone'));
  });

  test('signing in again on the same page keeps what was typed', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    renderAt('photos');
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.type(screen.getByLabelText('Listing title'), ' today');
    vi.mocked(listingsApi.fetchListingPhotos).mockClear();

    // The session ends and the owner signs in again.
    act(() => clearSession({ keepSellerDraft: true }));
    act(() => {
      signInAsBuyer();
    });

    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    expect(screen.getByLabelText('Listing title')).toHaveValue(`${READY.title} today`);
  });

  test('a draft kept from an expired session is shown to its owner only', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const first = renderAt('photos');
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.type(screen.getByLabelText('Listing title'), ' today');
    act(() => clearSession({ keepSellerDraft: true }));
    first.unmount();

    // Signed out, nobody is shown it, and the empty form does not replace it.
    const signedOut = renderAt('photos');
    await screen.findByRole('heading', { name: /What are you listing/ });
    expect(screen.queryByDisplayValue('580029')).not.toBeInTheDocument();
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toContain(`${READY.title} today`);
    signedOut.unmount();

    signInAsBuyer();
    renderAt('photos');
    await waitFor(() => expect(screen.getByLabelText('Listing title')).toHaveValue(`${READY.title} today`));
  });

  test('another account signing in after an expired session starts an empty form', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const first = renderAt('photos');
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.type(screen.getByLabelText('Listing title'), ' today');
    act(() => clearSession({ keepSellerDraft: true }));
    first.unmount();
    vi.mocked(listingsApi.fetchOwnListing).mockClear();

    signInAsBuyer({ id: 'user-other' });
    renderAt('photos');

    await screen.findByRole('heading', { name: /What are you listing/ });
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).not.toContain('today');
    expect(unsentMark()).toBeNull();
    expect(listingsApi.fetchOwnListing).not.toHaveBeenCalled();
  });

  test('Continue waits for the account’s newer copy, which keeps all but what was typed meanwhile', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft({ title: 'Changed on the phone', description: 'Written on the phone.' });
    const newer = await listingsApi.fetchOwnListing('d-1');
    let answer = (_value: typeof newer) => {};
    vi.mocked(listingsApi.fetchOwnListing).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    renderAt('photos');

    expect(await screen.findByRole('button', { name: 'Opening your draft…' })).toBeDisabled();
    await user.clear(screen.getByLabelText('Listing title'));
    await user.type(screen.getByLabelText('Listing title'), 'Typed while it loaded');
    await act(async () => answer(newer));

    expect(screen.getByLabelText('Listing title')).toHaveValue('Typed while it loaded');
    expect(screen.getByLabelText(/description/i)).toHaveValue('Written on the phone.');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  /** What the last save sent. */
  const lastSave = () => vi.mocked(listingsApi.updateListing).mock.lastCall?.[1];

  test('signing in from the form reads the account’s copy before anything is saved', async () => {
    const user = userEvent.setup();
    vi.spyOn(otpApi, 'sendPhoneOtp').mockResolvedValue();
    vi.spyOn(otpApi, 'verifyPhoneOtp').mockResolvedValue({
      onboardingRequired: false,
      user: { id: 'u-1', phone: '+919845012345', fullName: 'Asha', role: 'buyer', isOnboarded: true },
    });
    onServerDraft({ title: 'Changed on the phone' });
    renderAt('photos');
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Sign in to post your property' }));
    await user.type(dialog.getByLabelText('Phone number'), '9845012345');
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    fireEvent.change(await dialog.findByLabelText(/Digit 1/i), { target: { value: '123456' } });

    await waitFor(() => expect(screen.getByLabelText('Listing title')).toHaveValue('Changed on the phone'));
    expect(listingsApi.updateListing).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(lastSave()).toMatchObject({ propertyType: 'apartment' }));
    expect(lastSave()?.title ?? 'Changed on the phone').toBe('Changed on the phone');
  });

  test('answers already saved do not count as unsent after signing in again', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    renderAt('photos');
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.type(screen.getByLabelText('Listing title'), ' today');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: /Amenities and rules/ });
    await user.click(screen.getByRole('button', { name: 'Back' }));

    onServerDraft({ title: 'Changed on the phone' });
    act(() => clearSession({ keepSellerDraft: true }));
    act(() => {
      signInAsBuyer();
    });

    await waitFor(() => expect(screen.getByLabelText('Listing title')).toHaveValue('Changed on the phone'));
  });

  test('after a reload, only the answers typed here win over the account’s newer copy', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft({ description: 'Written on the phone.' });
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const first = renderAt('photos');
    await screen.findByRole('alert');
    await user.type(screen.getByLabelText('Listing title'), ' today');
    first.unmount();

    renderAt('photos');

    await waitFor(() => expect(screen.getByLabelText(/^Description/)).toHaveValue('Written on the phone.'));
    expect(screen.getByLabelText('Listing title')).toHaveValue(`${READY.title} today`);
  });

  test('going back a step while a linked draft opens does not stop it opening', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft({ title: 'Changed on the phone' });
    const newer = await listingsApi.fetchOwnListing('d-1');
    let answer = (_value: typeof newer) => {};
    vi.mocked(listingsApi.fetchOwnListing).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    render(
      <MemoryRouter initialEntries={['/properties/post?draft=d-1&step=photos']}>
        <PostPropertyPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Opening your draft…' })).toBeDisabled();
    await act(async () => answer(newer));

    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toContain('Changed on the phone');
  });

  test('what is typed while another draft opens is kept, and nothing of the form it replaces', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft({ title: 'The other flat', description: 'About the other flat.' });
    saveDraft({ ...READY, description: 'About the first flat.' });
    const other = await listingsApi.fetchOwnListing('d-1');
    let answer = (_value: typeof other) => {};
    vi.mocked(listingsApi.fetchOwnListing).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    render(
      <MemoryRouter initialEntries={['/properties/post?draft=d-1&step=photos']}>
        <PostPropertyPage />
      </MemoryRouter>,
    );
    await user.type(await screen.findByLabelText('Listing title'), '!');
    await act(async () => answer(other));

    expect(screen.getByLabelText('Listing title')).toHaveValue(`${READY.title}!`);
    expect(screen.getByLabelText(/^Description/)).toHaveValue('About the other flat.');
  });

  test('a new draft whose first save fails loses nothing on a reload', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft({ description: 'Close to the bus stand.' });
    const first = renderAt();
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.click(screen.getByRole('radio', { name: 'Agent' }));
    await user.click(screen.getByRole('radio', { name: 'Exclusive mandate' }));
    vi.mocked(listingsApi.startListingDraft).mockResolvedValue({ ...LISTING, id: 'd-2', status: 'draft' });
    vi.mocked(listingsApi.updateListing).mockRejectedValue(new TypeError('Failed to fetch'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(listingsApi.updateListing).toHaveBeenCalledWith('d-2', expect.anything()));
    await waitFor(() => expect(storedDraft().serverId).toBe('d-2'));
    first.unmount();

    // The account's new draft: started, and nothing saved to it.
    vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue({
      listing: {
        id: 'd-2', listingCode: 'PROP-2026-000011', title: '', purpose: 'rent', propertyType: 'apartment',
        localityPublic: '', city: '', state: '', isVerified: false, isAvailable: false, publishedAt: null,
      },
      status: 'draft',
      relationship: 'exclusive_agent',
    });
    vi.mocked(listingsApi.fetchListingPhotos).mockClear();
    renderAt();

    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-2'));
    expect(storedDraft()).toMatchObject({
      role: 'agent', title: READY.title, description: 'Close to the bus stand.', locality: 'Vidyanagar', area: '1050',
    });
  });

  test('a kind of property chosen here is kept with its group', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    renderAt();
    await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalledWith('d-1'));
    await user.click(screen.getByRole('radio', { name: 'Villa' }));

    expect(JSON.parse(unsentMark()!)).toEqual(expect.arrayContaining(['propertyType', 'category']));
  });

  test('someone else signing in on the open page starts an empty form, and nothing is saved for them', async () => {
    const user = userEvent.setup();
    vi.spyOn(otpApi, 'sendPhoneOtp').mockResolvedValue();
    vi.spyOn(otpApi, 'verifyPhoneOtp').mockResolvedValue({
      onboardingRequired: false,
      user: { id: 'user-other', phone: '+919845012345', fullName: 'Asha', role: 'buyer', isOnboarded: true },
    });
    signInAsBuyer();
    saveDraft(READY);
    renderAt('photos');
    await user.type(await screen.findByLabelText('Listing title'), ' today');
    act(() => clearSession({ keepSellerDraft: true }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Sign in to post your property' }));
    await user.type(dialog.getByLabelText('Phone number'), '9845012345');
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    fireEvent.change(await dialog.findByLabelText(/Digit 1/i), { target: { value: '123456' } });

    await screen.findByRole('heading', { name: /What are you listing/ });
    for (const theirs of ['today', READY.title, READY.locality]) {
      expect(localStorage.getItem('buybuild_owner_listing_draft_v1') ?? '').not.toContain(theirs);
      expect(document.body).not.toHaveTextContent(theirs);
    }
    expect(unsentMark()).toBeNull();
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  describe('when the account changes in another tab', () => {
    const OTHER = { id: 'user-other', phone: '+919845012345', name: 'Asha', isOnboarded: true };
    const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    const holdsNothing = () => {
      for (const theirs of [READY.title, READY.locality]) {
        expect(localStorage.getItem('buybuild_owner_listing_draft_v1') ?? '').not.toContain(theirs);
        expect(document.body).not.toHaveTextContent(theirs);
        expect(screen.queryByDisplayValue(theirs)).not.toBeInTheDocument();
      }
      expect(unsentMark()).toBeNull();
    };

    test('the next person gets an empty form', async () => {
      signInAsBuyer();
      saveDraft(READY);
      renderAt('photos');
      await screen.findByLabelText('Listing title');
      act(() => setSession(OTHER, 'buyer'));

      await screen.findByRole('heading', { name: /What are you listing/ });
      holdsNothing();
    });

    test('signing out empties the form, and nothing of it is written back', async () => {
      const user = userEvent.setup();
      signInAsBuyer();
      saveDraft(READY);
      renderAt('photos');
      await screen.findByLabelText('Listing title');
      act(() => clearSession());

      await screen.findByRole('heading', { name: /What are you listing/ });
      await user.click(screen.getByRole('radio', { name: 'Agent' }));
      const stored = localStorage.getItem('buybuild_owner_listing_draft_v1')!;
      expect(stored).toContain('agent');
      expect(stored).not.toContain(READY.title);
      expect(stored).not.toContain(READY.locality);
    });

    test('the last notice and the linked draft do not follow', async () => {
      signInAsBuyer();
      onServerDraft();
      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/properties/post',
              search: '?draft=d-1',
              state: { postAgain: { listingCode: 'PROP-2026-000001', reason: 'Add a clearer photo.' } },
            },
          ]}
        >
          <PostPropertyPage />
        </MemoryRouter>,
      );
      await screen.findByRole('region', { name: 'Posting again' });
      await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalled());
      vi.mocked(listingsApi.fetchOwnListing).mockClear();
      act(() => setSession(OTHER, 'buyer'));

      await waitFor(() => expect(screen.queryByRole('region', { name: 'Posting again' })).not.toBeInTheDocument());
      await settle();
      expect(listingsApi.fetchOwnListing).not.toHaveBeenCalled();
      holdsNothing();
    });

    test('a save on its way starts no draft for the next person', async () => {
      const user = userEvent.setup();
      signInAsBuyer();
      onServerDraft();
      let deleted = () => {};
      vi.mocked(listingsApi.deleteListing).mockReturnValue(new Promise((resolve) => (deleted = resolve)));
      renderAt();
      await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalled());
      await user.click(screen.getByRole('radio', { name: 'Agent' }));
      await user.click(screen.getByRole('radio', { name: 'Exclusive mandate' }));
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await waitFor(() => expect(listingsApi.deleteListing).toHaveBeenCalled());
      act(() => setSession(OTHER, 'buyer'));
      deleted();
      await settle();

      expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
      expect(listingsApi.updateListing).not.toHaveBeenCalled();
      holdsNothing();
    });

    test('photos still waiting are not sent', async () => {
      const user = userEvent.setup();
      signInAsBuyer();
      onServerDraft();
      const names: string[] = [];
      let arrived = () => {};
      vi.mocked(listingsApi.uploadListingPhoto).mockImplementation(async (_id, file) => {
        names.push(file.name);
        await new Promise<void>((resolve) => (arrived = resolve));
        return { id: file.name, url: '/p', isCover: false, kind: 'photo' as const, tag: null };
      });
      renderAt('photos');
      await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalled());
      await user.upload(screen.getByLabelText(/^Photos/), [png('one.png'), png('two.png')]);
      await waitFor(() => expect(names).toEqual(['one.png']));
      act(() => setSession(OTHER, 'buyer'));
      arrived();
      await settle();

      expect(names).toEqual(['one.png']);
      expect(listingsApi.setListingCover).not.toHaveBeenCalled();
    });

    test('an expired session keeps the form for the same person', async () => {
      const user = userEvent.setup();
      signInAsBuyer();
      onServerDraft();
      renderAt('photos');
      await waitFor(() => expect(listingsApi.fetchListingPhotos).toHaveBeenCalled());
      await user.type(screen.getByLabelText('Listing title'), ' today');
      act(() => clearSession({ keepSellerDraft: true }));
      act(() => signInAsBuyer());
      await settle();

      expect(screen.getByLabelText('Listing title')).toHaveValue(`${READY.title} today`);
    });
  });

  test('a draft kept after an expired session is opened again once its owner signs in', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    clearSession({ keepSellerDraft: true });
    renderAt('photos');
    await screen.findByRole('heading', { name: /What are you listing/ });
    act(() => signInAsBuyer());

    await waitFor(() => expect(listingsApi.fetchOwnListing).toHaveBeenCalledWith('d-1'));
    await user.click(await screen.findByRole('radio', { name: 'Agent' }));
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toContain(READY.title);
  });

  test('a retry overtaken by "Start a new one" changes nothing', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    onServerDraft();
    const owned = await listingsApi.fetchOwnListing('d-1');
    let answer = (_value: typeof owned) => {};
    vi.mocked(listingsApi.fetchOwnListing)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    renderAt('photos');
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('button', { name: 'Trying…' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Start a new one' }));
    await user.clear(screen.getByLabelText('Listing title'));
    await user.type(screen.getByLabelText('Listing title'), 'A new flat');
    await act(async () => answer(owned));

    expect(screen.getByLabelText('Listing title')).toHaveValue('A new flat');
    expect(storedDraft().serverId).toBe('');
  });

  test('a step writing back the city it already had is not an unsent change', async () => {
    signInAsBuyer();
    onServerDraft();
    renderAt('location');

    await waitFor(() => expect(geoApi.lookupPincode).toHaveBeenCalled());
    await screen.findByRole('heading', { name: /Where is it/ });

    expect(unsentMark()).toBeNull();
  });
});

describe('photos sent to the draft as they are picked', () => {
  /** Each upload held open until the test lets it arrive; its server id is `<draft>-<file>`. */
  function heldUploads() {
    const held: { draftId: string; arrive: () => void }[] = [];
    vi.spyOn(listingsApi, 'uploadListingPhoto').mockImplementation(
      (draftId, file) =>
        new Promise((resolve) => {
          held.push({
            draftId,
            arrive: () =>
              resolve({ id: `${draftId}-${file.name}`, url: '/p', isCover: false, kind: 'photo' as const, tag: null }),
          });
        }),
    );
    return held;
  }

  beforeEach(() => {
    URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(listingsApi, 'setListingCover').mockResolvedValue();
    vi.spyOn(listingsApi, 'setListingPhotoTag').mockResolvedValue();
    vi.spyOn(listingsApi, 'deleteListingPhoto').mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());

  test('opening another draft while a photo is on its way to the old one sends it again to the new one', async () => {
    const held = heldUploads();
    let listed = (_photos: Awaited<ReturnType<typeof listingsApi.fetchListingPhotos>>) => undefined as void;
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockImplementation(
      () => new Promise((resolve) => (listed = resolve)),
    );
    const { result, rerender } = renderHook(({ id }) => useDraftPhotos(id, () => undefined), {
      initialProps: { id: 'x' },
    });
    act(() => result.current.add([png('front.png')], 'photo'));
    await waitFor(() => expect(held).toHaveLength(1));

    // As the page resumes a draft: the new id and the load in the same tick, the list read after a render.
    act(() => {
      rerender({ id: 'b' });
      void result.current.load('b');
    });
    await act(async () => listed([]));
    await act(async () => held[0]!.arrive());

    await waitFor(() => expect(held.map((upload) => upload.draftId)).toEqual(['x', 'b']));
    await act(async () => held[1]!.arrive());
    await waitFor(() => expect(result.current.photos[0]).toMatchObject({ status: 'uploaded', serverId: 'b-front.png' }));
    expect(result.current.photos).toHaveLength(1);
  });

  test('a draft reloaded while a photo is on its way shows that photo once', async () => {
    const held = heldUploads();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([
      { id: 'd-front.png', url: '/v1/listings/photos/d-front.png', isCover: true, kind: 'photo', tag: null, removedReason: null },
    ]);
    const { result } = renderHook(() => useDraftPhotos('d', () => undefined));
    act(() => result.current.add([png('front.png')], 'photo'));
    await waitFor(() => expect(held).toHaveLength(1));

    await act(async () => result.current.load('d'));
    await act(async () => held[0]!.arrive());

    await waitFor(() => expect(result.current.photos).toHaveLength(1));
    expect(result.current.photos[0]).toMatchObject({ status: 'uploaded', serverId: 'd-front.png', file: null });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:front.png');
  });

  test('a cover picked while the first photo is being made cover is sent after it', async () => {
    const onServer = ['a', 'b', 'c'].map((id) => ({ id, url: id, kind: 'photo' as const, tag: null, isCover: false, removedReason: null }));
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue(
      onServer as unknown as Awaited<ReturnType<typeof listingsApi.fetchListingPhotos>>,
    );
    let arrive = () => undefined as void;
    vi.mocked(listingsApi.setListingCover).mockImplementationOnce(() => new Promise((resolve) => (arrive = () => resolve())));
    const { result } = renderHook(() => useDraftPhotos('d', () => undefined));
    await act(async () => {
      await result.current.load('d');
    });

    // Removing a photo makes the first one the cover; "Make cover" on another follows before that lands.
    await act(async () => {
      await result.current.remove('c');
    });
    let made: Promise<boolean> | undefined;
    act(() => {
      made = result.current.makeCover('b');
    });
    expect(listingsApi.setListingCover).toHaveBeenCalledTimes(1);

    await act(async () => {
      arrive();
      await made;
    });
    expect(vi.mocked(listingsApi.setListingCover).mock.calls).toEqual([
      ['d', 'a'],
      ['d', 'b'],
    ]);
    expect(result.current.photos[0]?.id).toBe('b');
  });

  test('a photo on its way when the draft restarts is sent again to the new draft', async () => {
    const held = heldUploads();
    const { result, rerender } = renderHook(({ id }) => useDraftPhotos(id, () => undefined), {
      initialProps: { id: 'x' },
    });
    act(() => result.current.add([png('front.png')], 'photo'));
    await waitFor(() => expect(held).toHaveLength(1));

    act(() => {
      result.current.restart();
      rerender({ id: 'y' });
    });
    await act(async () => held[0]!.arrive());
    await waitFor(() => expect(held.map((upload) => upload.draftId)).toEqual(['x', 'y']));
    await act(async () => held[1]!.arrive());
    await waitFor(() => expect(result.current.photos[0]).toMatchObject({ status: 'uploaded', serverId: 'y-front.png' }));
  });
});
