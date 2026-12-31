import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import * as shortlist from '../../../shared/api/shortlist.api';
import * as store from '../../../shared/stores/shortlist.store';
import { SavedListings } from '../components/SavedListings';

const LISTING = {
  listingCode: 'PROP-1',
  title: '2 BHK in Vidyanagar',
  purpose: 'rent',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  isAvailable: true,
} as PublicListing;

afterEach(() => vi.restoreAllMocks());

describe('removing a saved property', () => {
  test('can be undone, with the keyboard already on Undo', async () => {
    const user = userEvent.setup();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({
      items: [LISTING],
    } as Awaited<ReturnType<typeof shortlist.fetchShortlist>>);
    const setSaved = vi.spyOn(store, 'setSaved').mockResolvedValue(undefined);
    render(<SavedListings />, { wrapper: MemoryRouter });

    await user.click(
      await screen.findByRole('button', { name: 'Remove 2 BHK in Vidyanagar from saved' }),
    );
    const undo = await screen.findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(undo).toHaveFocus());
    await user.click(undo);

    expect(setSaved).toHaveBeenLastCalledWith('PROP-1', true);
    expect(await screen.findByRole('link', { name: '2 BHK in Vidyanagar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Saved properties' })).toHaveFocus();
  });

  test('asks first for a home that is no longer listed, and offers no Undo', async () => {
    const user = userEvent.setup();
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({
      items: [],
      noLongerListed: [{ ...LISTING, reason: 'paused' }],
    } as unknown as Awaited<ReturnType<typeof shortlist.fetchShortlist>>);
    const setSaved = vi.spyOn(store, 'setSaved').mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    render(<SavedListings />, { wrapper: MemoryRouter });
    const remove = () =>
      screen.findByRole('button', { name: 'Remove 2 BHK in Vidyanagar from saved' });

    await user.click(await remove());
    expect(setSaved).not.toHaveBeenCalled();
    await user.click(await remove());

    expect(confirm).toHaveBeenCalledTimes(2);
    expect(setSaved).toHaveBeenCalledWith('PROP-1', false);
    expect(screen.getByRole('heading', { name: 'Saved properties' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });
});
