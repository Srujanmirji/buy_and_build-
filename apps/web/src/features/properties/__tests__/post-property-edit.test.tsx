import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { Listing, OwnedListing, PublicListing } from '@buybuild/contracts/types';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import {
  CATEGORIES,
  EMPTY_DRAFT,
  newPgRoom,
  toFields,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { PostPropertyPage } from '../routes/PostPropertyPage';
import { SavedNotice } from '../../../shared/components/SavedNotice';
import * as listingsApi from '../../../shared/api/listings.api';
import * as geoApi from '../../../shared/api/geo.api';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';

/**
 * A posted listing reopened in the post form: every step is filled from the
 * listing, what cannot change is shown not asked, and saving never posts.
 */
const FLAT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'rent',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15000',
  deposit: '45000',
  bedrooms: '2',
  area: '1050',
  title: '2 BHK flat for rent in Vidyanagar',
  description: 'Light, quiet, close to the bus stop.',
};

const PG: OwnerListingDraft = {
  ...FLAT,
  category: 'pg',
  propertyType: 'pg',
  price: '',
  area: '',
  bedrooms: '',
  pgName: 'Sunrise PG',
  pgFor: 'women',
  pgSuitableFor: ['students'],
  pgRooms: [
    { ...newPgRoom('2'), rent: '8000', hasAc: true, beds: '3' },
    { ...newPgRoom('1'), rent: '12000', hasAttachedBath: true },
  ],
};

/** The listing read back the way the server returns it to its owner. */
function owned(draft: OwnerListingDraft, status: OwnedListing['status'] = 'published'): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const { relationship, unitNoPrivate, exactAddressPrivate, noBrokerResponses, isExclusive, shownBy, secondaryPhone, ...shown } =
    sent;
  return {
    listing: {
      ...shown,
      id: 'l-1',
      listingCode: 'PROP-2026-000001',
      isVerified: false,
      isAvailable: true,
      publishedAt: '2026-08-17T12:00:00.000Z',
    } as PublicListing,
    status,
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
  };
}

// A data router, which the unsaved-changes guard needs.
function renderEdit(step = '') {
  const router = createMemoryRouter(
    [
      { path: '/properties/edit/:listingId', element: <PostPropertyPage editListingId="l-1" /> },
      { path: '/properties/post', element: <p>The post form</p> },
      { path: '/account/listings', element: <SavedNotice /> },
    ],
    { initialEntries: [`/properties/edit/l-1${step ? `?step=${step}` : ''}`] },
  );
  return render(<RouterProvider router={router} />);
}

async function continueTo(user: ReturnType<typeof userEvent.setup>, heading: RegExp) {
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: heading });
}

describe('editing a posted listing in the post form', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    URL.revokeObjectURL = vi.fn();
    localStorage.clear();
    clearSession();
    signInAsBuyer();
    vi.spyOn(geoApi, 'lookupPincode').mockResolvedValue({
      pincode: '580029',
      district: 'Dharwad',
      state: 'Karnataka',
      isDeliverable: true,
      localities: ['Vidyanagar'],
    });
    vi.spyOn(listingsApi, 'fetchOwnListing').mockResolvedValue(owned(FLAT));
    vi.spyOn(listingsApi, 'updateListing').mockResolvedValue({ id: 'l-1' } as Listing);
    vi.spyOn(listingsApi, 'publishListingDraft').mockResolvedValue({ id: 'l-1' } as Listing);
    vi.spyOn(listingsApi, 'startListingDraft').mockResolvedValue({ id: 'new' } as Listing);
    vi.spyOn(listingsApi, 'deleteListing').mockResolvedValue();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    vi.spyOn(listingsApi, 'fetchListingVideo').mockResolvedValue(null);
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
  });
  afterEach(() => vi.restoreAllMocks());

  test('fills every step from the listing, and shows what cannot change instead of asking', async () => {
    const user = userEvent.setup();
    renderEdit();

    expect(await screen.findByText('Fixed once posted')).toBeInTheDocument();
    expect(screen.getByText('Rent it out')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Sell it' })).not.toBeInTheDocument();
    expect(screen.getByText(/To change them, post a new listing/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Flat / Apartment' })).toBeChecked();
    // Every kind of residential property is offered, not a handful.
    for (const type of CATEGORIES[0]!.types) {
      expect(screen.getByRole('radio', { name: type.label })).toBeInTheDocument();
    }

    await continueTo(user, /Where is it/);
    expect(screen.getByLabelText('Pincode')).toHaveValue('580029');
    await continueTo(user, /Property profile/);
    await continueTo(user, /Price and terms/);
    expect(screen.getByLabelText('Monthly rent')).toHaveValue('15000');
    await continueTo(user, /Photos and a title/);
    expect(screen.getByLabelText('Listing title')).toHaveValue(FLAT.title);
  });

  test('saving sends only what changed, to the listing itself, and never starts or posts one', async () => {
    const user = userEvent.setup();
    renderEdit('photos');

    const title = await screen.findByLabelText('Listing title');
    await user.clear(title);
    await user.type(title, 'Bright 2 BHK in Vidyanagar');
    await continueTo(user, /Amenities and rules/);

    expect(listingsApi.updateListing).toHaveBeenCalledTimes(1);
    expect(listingsApi.updateListing).toHaveBeenCalledWith('l-1', { title: 'Bright 2 BHK in Vidyanagar' });
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
    expect(listingsApi.deleteListing).not.toHaveBeenCalled();
  });

  test('a listing keeps the city it was posted with while its pincode is the same', async () => {
    const user = userEvent.setup();
    // Changing the city would send it back for a check and undo its document check.
    vi.mocked(geoApi.lookupPincode).mockImplementation(async (pincode) => ({
      pincode,
      district: 'Dharwad',
      city: 'Hubballi',
      state: 'Karnataka',
      isDeliverable: true,
      localities: [],
    }));
    renderEdit('location');
    const pincode = await screen.findByLabelText('Pincode');
    await waitFor(() => expect(geoApi.lookupPincode).toHaveBeenCalled());
    expect(await screen.findByText('Dharwad, Karnataka')).toBeInTheDocument();

    await user.type(pincode, '{Backspace}8');
    expect(await screen.findByText('Hubballi, Karnataka')).toBeInTheDocument();
    await user.type(pincode, '{Backspace}9');
    expect(await screen.findByText('Dharwad, Karnataka')).toBeInTheDocument();
    await continueTo(user, /Property profile/);
    expect(listingsApi.updateListing).not.toHaveBeenCalled();
  });

  test('a step with nothing changed sends nothing', async () => {
    const user = userEvent.setup();
    renderEdit('photos');
    await screen.findByLabelText('Listing title');
    await continueTo(user, /Amenities and rules/);
    expect(listingsApi.updateListing).not.toHaveBeenCalled();
  });

  test('editing says every step is saved, and shown, as it is continued, and the last step does not promise otherwise', async () => {
    const user = userEvent.setup();
    renderEdit('amenities');
    await screen.findByRole('heading', { name: /Amenities and rules/ });
    const note = screen.getByText(/Continue saves each step to your listing straight away/);
    expect(note).toHaveTextContent('Most owners’ live listings show the change to buyers at once');
    expect(note).toHaveTextContent('An agent’s or builder’s can be hidden until we have checked it');

    await continueTo(user, /Review and finish/);
    expect(screen.queryByText(/before saving/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  test('the last step says Save and finish, goes back to the list with a message, and never publishes', async () => {
    const user = userEvent.setup();
    renderEdit('amenities');
    await screen.findByRole('heading', { name: /Amenities and rules/ });
    await continueTo(user, /Review and finish/);
    expect(screen.queryByRole('button', { name: 'Post listing' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save and finish' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Your changes are saved.'));
    expect(listingsApi.publishListingDraft).not.toHaveBeenCalled();
    expect(listingsApi.startListingDraft).not.toHaveBeenCalled();
  });

  test('an edit the server sends back for a check says so on the way back to the list', async () => {
    const user = userEvent.setup();
    vi.mocked(listingsApi.updateListing).mockResolvedValue({ id: 'l-1', status: 'pending_review' } as Listing);
    renderEdit('photos');
    const title = await screen.findByLabelText('Listing title');
    await user.clear(title);
    await user.type(title, 'Bright three bedroom flat near the park');
    await continueTo(user, /Amenities and rules/);
    await continueTo(user, /Review and finish/);

    await user.click(screen.getByRole('button', { name: 'Save and finish' }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Our team checks them before your listing shows again.'),
    );
  });

  test('a live PG rent edit is sent as its room options, which is where the server prices it', async () => {
    const user = userEvent.setup();
    vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue(owned(PG));
    renderEdit('details');

    const [first] = await screen.findAllByLabelText('Rent per bed, a month');
    await user.clear(first!);
    await user.type(first!, '9000');
    await continueTo(user, /Price and terms/);

    await waitFor(() => expect(listingsApi.updateListing).toHaveBeenCalledTimes(1));
    const [id, patch] = vi.mocked(listingsApi.updateListing).mock.calls[0]!;
    expect(id).toBe('l-1');
    // The rent a PG is listed at is its cheapest bed; the server works that out from the rooms too.
    expect(Object.keys(patch).sort()).toEqual(['monthlyRentPaise', 'pgRoomOptions']);
    expect(patch.monthlyRentPaise).toBe(900000);
    expect(patch.pgRoomOptions?.map((room) => room.rentPaise).sort((a, b) => a - b)).toEqual([900000, 1200000]);
  });

  test('a PG shows as a PG', async () => {
    vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue(owned(PG));
    renderEdit();
    expect(await screen.findByRole('radio', { name: 'PG / Co-living' })).toBeChecked();
  });

  test('a draft is finished in the post form, not edited', async () => {
    vi.mocked(listingsApi.fetchOwnListing).mockResolvedValue(owned(FLAT, 'draft'));
    renderEdit();
    expect(await screen.findByText('The post form')).toBeInTheDocument();
  });

  test('says why when the listing cannot be opened', async () => {
    vi.mocked(listingsApi.fetchOwnListing).mockRejectedValue(new Error('No such listing'));
    renderEdit();
    expect(await screen.findByRole('alert')).toHaveTextContent('No such listing');
    expect(screen.getByRole('link', { name: 'Back to my listings' })).toHaveAttribute('href', '/account/listings');
  });

  test('every property type is offered under its category: eighteen in all', () => {
    expect(CATEGORIES.flatMap((category) => category.types.map((type) => type.value))).toHaveLength(18);
  });

  test('asks before leaving an edit that is not saved yet, and stays on No', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderEdit('photos');

    await user.type(await screen.findByLabelText('Listing title'), ' with a balcony');
    await user.click(screen.getByRole('link', { name: 'Back to my listings' }));

    expect(confirm).toHaveBeenCalledWith('You have changes that are not saved. Leave without saving?');
    expect(screen.getByRole('link', { name: 'Back to my listings' })).toBeInTheDocument();
  });

  test('after a save, the browser reads its copies of the listing afresh', async () => {
    const user = userEvent.setup();
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 204 }));
    vi.mocked(listingsApi.updateListing).mockResolvedValue({ id: 'l-1', listingCode: 'BB-1' } as Listing);
    renderEdit('photos');

    await user.type(await screen.findByLabelText('Listing title'), ' with a balcony');
    await continueTo(user, /Amenities and rules/);

    for (const path of ['/v1/listings/public/BB-1', '/properties/BB-1.data']) {
      expect(fetch).toHaveBeenCalledWith(path, expect.objectContaining({ cache: 'reload' }));
    }
  });
});
