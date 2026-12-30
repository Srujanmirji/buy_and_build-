import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { ShortlistButton } from '../components/ShortlistButton';
import { SavedListings } from '../../features/account/components/SavedListings';
import * as shortlist from '../api/shortlist.api';
import { ApiError } from '../api/problem';
import { clearSession } from '../stores/session.store';
import { resetShortlistForTests } from '../stores/shortlist.store';
import { signInAsBuyer } from '../../test/sessionTestUtils';

/** A buyer saving properties to come back to. */
const LISTING: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  salePricePaise: 95_00_000_00,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
};

function renderWithRouter(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
  resetShortlistForTests();
});

describe('the save button', () => {
  test('shows an already-saved listing as saved', async () => {
    signInAsBuyer();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [LISTING] });

    renderWithRouter(<ShortlistButton listingCode={LISTING.listingCode} title={LISTING.title} />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save 2 BHK in Unkal' })).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  test('saves, and unsaves, for a signed-in buyer', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [] });
    const save = vi.spyOn(shortlist, 'saveListing').mockResolvedValue();
    const unsave = vi.spyOn(shortlist, 'unsaveListing').mockResolvedValue();

    renderWithRouter(<ShortlistButton listingCode={LISTING.listingCode} title={LISTING.title} variant="inline" />);
    await user.click(await screen.findByRole('button', { name: /save property/i }));

    expect(save).toHaveBeenCalledWith('PROP-2026-000001');
    expect(await screen.findByRole('button', { name: /saved/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /saved/i }));
    expect(unsave).toHaveBeenCalledWith('PROP-2026-000001');
    expect(await screen.findByRole('button', { name: /save property/i })).toBeInTheDocument();
  });

  test('puts the heart back and says why when the save fails', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [] });
    vi.spyOn(shortlist, 'saveListing').mockRejectedValue(
      new ApiError(503, 'The service is temporarily unavailable.'),
    );

    renderWithRouter(<ShortlistButton listingCode={LISTING.listingCode} title={LISTING.title} />);
    const heart = await screen.findByRole('button', { name: 'Save 2 BHK in Unkal' });
    await user.click(heart);

    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(heart).toHaveAttribute('aria-pressed', 'false');
  });

  test('asks a signed-out visitor to sign in, and saves nothing yet', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(shortlist, 'saveListing').mockResolvedValue();

    renderWithRouter(<ShortlistButton listingCode={LISTING.listingCode} title={LISTING.title} />);
    await user.click(screen.getByRole('button', { name: 'Save 2 BHK in Unkal' }));

    expect(await screen.findByText('Sign in to save properties')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
});

describe('saved properties on the account page', () => {
  test('lists what was saved, saying which have since sold', async () => {
    signInAsBuyer();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({
      items: [LISTING, { ...LISTING, listingCode: 'PROP-2', title: 'Plot in Gokul', isAvailable: false }],
    });

    renderWithRouter(<SavedListings />);

    expect(await screen.findByRole('link', { name: '2 BHK in Unkal' })).toHaveAttribute(
      'href',
      '/properties/PROP-2026-000001',
    );
    expect(screen.getByText('Sold')).toBeInTheDocument();
  });

  test('says how to save something when the list is empty', async () => {
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [] });

    renderWithRouter(<SavedListings />);

    expect(await screen.findByText(/nothing saved yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse properties' })).toBeInTheDocument();
  });

  test('offers a retry when the list cannot load', async () => {
    const user = userEvent.setup();
    const fetchList = vi
      .spyOn(shortlist, 'fetchShortlist')
      .mockRejectedValueOnce(new Error('Could not load your saved properties.'))
      .mockResolvedValueOnce({ items: [LISTING] });

    renderWithRouter(<SavedListings />);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: '2 BHK in Unkal' })).toBeInTheDocument();
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  test('removes a saved property', async () => {
    const user = userEvent.setup();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [LISTING] });
    const unsave = vi.spyOn(shortlist, 'unsaveListing').mockResolvedValue();

    renderWithRouter(<SavedListings />);
    await user.click(await screen.findByRole('button', { name: 'Remove 2 BHK in Unkal from saved' }));

    expect(unsave).toHaveBeenCalledWith('PROP-2026-000001');
    expect(await screen.findByText(/nothing saved yet/i)).toBeInTheDocument();
  });

  test('keeps a saved listing that expired, as no longer listed, with no price, and lets it go', async () => {
    const user = userEvent.setup();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({
      items: [],
      noLongerListed: [
        {
          listingCode: 'PROP-3',
          title: 'Expired flat',
          city: 'Hubballi',
          localityPublic: 'Vidyanagar',
          propertyType: 'apartment',
          reason: 'expired',
        },
      ],
    });
    const unsave = vi.spyOn(shortlist, 'unsaveListing').mockResolvedValue();

    renderWithRouter(<SavedListings />);

    expect(await screen.findByRole('link', { name: 'Expired flat' })).toHaveAttribute('href', '/properties/PROP-3');
    expect(screen.getByText('No longer listed')).toBeInTheDocument();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Remove Expired flat from saved' }));
    expect(unsave).toHaveBeenCalledWith('PROP-3');
    expect(await screen.findByText(/nothing saved yet/i)).toBeInTheDocument();
  });
});
