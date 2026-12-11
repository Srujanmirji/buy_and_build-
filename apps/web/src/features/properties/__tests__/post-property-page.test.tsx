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
import { EMPTY_DRAFT, saveDraft } from '../post-property';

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
    vi.spyOn(listingsApi, 'submitListing').mockResolvedValue(LISTING);
    vi.spyOn(listingsApi, 'uploadListingPhoto').mockResolvedValue({ id: 'p', url: '/p', isCover: true });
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
    expect(listingsApi.submitListing).not.toHaveBeenCalled();
  });

  test('an agent is told the listing waits for approval, with no public link to share', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, role: 'agent', agentMandate: 'exclusive_agent', isOwner: true });
    vi.mocked(listingsApi.submitListing).mockResolvedValue({ ...LISTING, status: 'pending_review' });
    renderAt('amenities');

    expect(screen.getByLabelText('The owner has authorised me to list this property.')).toBeChecked();
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument();
    expect(listingsApi.submitListing).toHaveBeenCalledWith(expect.objectContaining({ relationship: 'exclusive_agent' }));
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
      return { id: file.name, url: '/p', isCover: order.length === 1 };
    });
    renderAt('photos');

    const picker = (await screen.findByLabelText(/^Photos/)) as HTMLInputElement;
    await user.upload(picker, [
      new File(['a'], 'front.png', { type: 'image/png' }),
      new File(['b'], 'kitchen.png', { type: 'image/png' }),
    ]);
    await user.click(screen.getByRole('button', { name: /Make cover/ }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(listingsApi.submitListing).toHaveBeenCalledWith(
      expect.objectContaining({ relationship: 'owner', monthlyRentPaise: 15_000_00, bedrooms: 2 }),
    );
    expect(order).toEqual(['kitchen.png', 'front.png']);
    expect(screen.getByRole('link', { name: 'See your listing' })).toHaveAttribute('href', '/properties/PROP-2026-000009');
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toBeNull();
  });

  test('a video goes up after the listing exists, and there is no voice-over to add', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    const sent: string[] = [];
    vi.spyOn(listingsApi, 'uploadListingVideo').mockImplementation(async (_id, file, _progress, media) => {
      sent.push(`${media}:${file.type}`);
      return { id: 'v', url: '/v', contentType: 'video/mp4' };
    });
    renderAt('photos');

    await user.upload((await screen.findByLabelText(/^Video/)) as HTMLInputElement, [
      new File(['v'], 'tour.mp4', { type: 'video/mp4' }),
    ]);
    expect(screen.queryByLabelText(/^Voice-over/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('heading', { name: 'Your listing is live' })).toBeInTheDocument();
    expect(sent).toEqual(['video:video/mp4']);
  });

  test('a photo that fails is offered again, and the listing stays posted', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft({ ...READY, isOwner: true });
    vi.mocked(listingsApi.uploadListingPhoto).mockRejectedValueOnce(new Error('offline'));
    renderAt('photos');

    await user.upload((await screen.findByLabelText(/^Photos/)) as HTMLInputElement, [
      new File(['a'], 'front.png', { type: 'image/png' }),
    ]);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('One photo did not upload.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByText('One photo did not upload.')).not.toBeInTheDocument());
    expect(listingsApi.submitListing).toHaveBeenCalledTimes(1);
  });

  test('nothing is sent until the owner says it is theirs', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    saveDraft(READY);
    renderAt('amenities');

    await user.click(await screen.findByRole('button', { name: 'Post listing' }));

    expect(screen.getByText('Confirm that you own this property.')).toBeInTheDocument();
    expect(listingsApi.submitListing).not.toHaveBeenCalled();
  });
});
