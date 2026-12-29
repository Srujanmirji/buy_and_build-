import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OwnListingPhoto } from '@buybuild/contracts/types';
import * as listingsApi from '../../../shared/api/listings.api';
import { ListingPhotoManager } from '../components/ListingPhotoManager';

/** An owner's photos and floor plans after posting. */
const photo = (id: string, extra: Partial<OwnListingPhoto> = {}): OwnListingPhoto => ({
  id,
  url: `/${id}`,
  isCover: false,
  kind: 'photo',
  tag: null,
  removedReason: null,
  ...extra,
});

function renderManager(propertyType = 'apartment') {
  render(<ListingPhotoManager listingId="l-1" title="2 BHK" propertyType={propertyType} onChanged={() => {}} />);
  return within(screen.getByRole('region', { name: 'Photos of 2 BHK' }));
}

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true));
afterEach(() => vi.restoreAllMocks());

describe('the owner’s photo manager', () => {
  test('counts live photos against 30, and shows a removed one with its reason and no cover', async () => {
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([
      photo('p1', { isCover: true }),
      photo('p2'),
      photo('p3', { removedReason: 'Shows a phone number.' }),
      photo('f1', { kind: 'floor_plan' }),
    ]);
    const region = renderManager();

    expect(await region.findByText('Photos · 2 of 30')).toBeInTheDocument();
    expect(region.getByText('Removed by Buy N Build: Shows a phone number.')).toBeInTheDocument();
    expect(region.getByRole('button', { name: 'Make photo 2 the cover' })).toBeInTheDocument();
    expect(region.queryByRole('button', { name: 'Make photo 3 the cover' })).not.toBeInTheDocument();
    expect(region.getByRole('button', { name: 'Remove photo 3' })).toBeInTheDocument();
    expect(region.queryByLabelText(/What’s in this photo, photo 3/)).not.toBeInTheDocument();
    expect(region.getByText('Floor plans · 1 of 10')).toBeInTheDocument();
    expect(region.getByRole('button', { name: 'Remove floor plan 1' })).toBeInTheDocument();
  });

  test('saves what a photo shows as a PATCH of its tag, and clears it with null', async () => {
    const user = userEvent.setup();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([photo('p1', { isCover: true })]);
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 204 }));
    const region = renderManager();

    const select = await region.findByLabelText(/What’s in this photo, photo 1/);
    expect(within(select).getByRole('option', { name: 'Balcony' })).toBeInTheDocument();
    await user.selectOptions(select, 'Kitchen');
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await user.selectOptions(select, 'Not sure');
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));

    expect(fetch.mock.calls.map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      ['/v1/listings/l-1/photos/p1', 'PATCH', JSON.stringify({ tag: 'kitchen' })],
      ['/v1/listings/l-1/photos/p1', 'PATCH', JSON.stringify({ tag: null })],
    ]);
  });

  test('keeps a tag the kind no longer offers, by name', async () => {
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([photo('p1', { tag: 'shop_front' })]);
    const region = renderManager();

    expect(await region.findByLabelText(/What’s in this photo, photo 1/)).toHaveDisplayValue('Shop front');
  });

  test('adds floor plans as floor plans', async () => {
    const user = userEvent.setup();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    const upload = vi
      .spyOn(listingsApi, 'uploadListingPhoto')
      .mockResolvedValue({ id: 'f1', url: '/f1', isCover: false, kind: 'floor_plan', tag: null });
    const region = renderManager();

    await user.upload(await region.findByLabelText('Add floor plans'), new File(['f'], 'plan.png', { type: 'image/png' }));

    await waitFor(() => expect(upload).toHaveBeenCalledWith('l-1', expect.any(File), { kind: 'floor_plan', signal: expect.any(AbortSignal) }));
    expect(await region.findByText('Floor plans added.')).toBeInTheDocument();
  });

  test('keeps the tag select enabled and focused while its change saves', async () => {
    const user = userEvent.setup();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([photo('p1')]);
    let finish = () => {};
    vi.spyOn(listingsApi, 'setListingPhotoTag').mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    const region = renderManager();

    const select = await region.findByLabelText(/What’s in this photo, photo 1/);
    select.focus();
    await user.selectOptions(select, 'Kitchen');

    expect(select).toBeEnabled();
    expect(select).toHaveFocus();
    expect(select).toHaveDisplayValue('Kitchen');
    finish();
    expect(await region.findByText('Photo updated.')).toBeInTheDocument();
  });

  test('says which picked files were skipped, after the rest are added', async () => {
    const user = userEvent.setup({ applyAccept: false });
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    vi.spyOn(listingsApi, 'uploadListingPhoto').mockResolvedValue(photo('p1'));
    const region = renderManager();

    await user.upload(await region.findByLabelText('Add photos'), [
      new File(['p'], 'a.png', { type: 'image/png' }),
      new File(['g'], 'b.gif', { type: 'image/gif' }),
    ]);

    expect(await region.findByText('Photos added.')).toBeInTheDocument();
    expect(region.getByRole('alert')).toHaveTextContent('Some files were skipped');
  });

  test('shows the photos that arrived before an upload failed part-way', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValueOnce([]).mockResolvedValue([photo('p1')]);
    vi.spyOn(listingsApi, 'uploadListingPhoto')
      .mockResolvedValueOnce(photo('p1'))
      .mockRejectedValueOnce(new Error('Upload failed.'));
    render(<ListingPhotoManager listingId="l-1" title="2 BHK" propertyType="apartment" onChanged={onChanged} />);
    const region = within(screen.getByRole('region', { name: 'Photos of 2 BHK' }));

    await user.upload(await region.findByLabelText('Add photos'), [
      new File(['a'], 'a.png', { type: 'image/png' }),
      new File(['b'], 'b.png', { type: 'image/png' }),
    ]);

    expect(await region.findByText('Upload failed.')).toBeInTheDocument();
    expect(await region.findByText('Photos · 1 of 30')).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  test('asks before deleting, and keeps the photo on No', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([photo('p1'), photo('f1', { kind: 'floor_plan' })]);
    const remove = vi.spyOn(listingsApi, 'deleteListingPhoto');
    const region = renderManager();

    await user.click(await region.findByRole('button', { name: 'Remove photo 1' }));
    await user.click(region.getByRole('button', { name: 'Remove floor plan 1' }));

    expect(window.confirm).toHaveBeenCalledTimes(2);
    expect(remove).not.toHaveBeenCalled();
  });

  test('after Remove, focus goes to the next photo\'s Remove, then the previous one\'s, then Add photos', async () => {
    const user = userEvent.setup();
    const live = [photo('p1', { isCover: true }), photo('p2'), photo('p3')];
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockImplementation(async () => [...live]);
    vi.spyOn(listingsApi, 'deleteListingPhoto').mockImplementation(async (_listing, id) => {
      live.splice(live.findIndex((item) => item.id === id), 1);
    });
    const region = renderManager();

    // The first goes: what was the second is now first.
    await user.click(await region.findByRole('button', { name: 'Remove photo 1' }));
    await waitFor(() => expect(region.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(2));
    await waitFor(() => expect(region.getByRole('button', { name: 'Remove photo 1' })).toHaveFocus());
    expect(region.getByRole('img', { name: '2 BHK, photo 1' })).toHaveAttribute('src', '/p2');

    // The last goes: focus falls back to the one before it.
    await user.click(region.getByRole('button', { name: 'Remove photo 2' }));
    await waitFor(() => expect(region.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(1));
    await waitFor(() => expect(region.getByRole('button', { name: 'Remove photo 1' })).toHaveFocus());

    await user.click(region.getByRole('button', { name: 'Remove photo 1' }));
    await waitFor(() => expect(region.getByLabelText('Add photos')).toHaveFocus());
  });

  test('after Make cover, focus stays with that photo in its new place; on failure, on the button', async () => {
    const user = userEvent.setup();
    let live = [photo('p1', { isCover: true }), photo('p2')];
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockImplementation(async () => [...live]);
    const cover = vi
      .spyOn(listingsApi, 'setListingCover')
      .mockRejectedValueOnce(new Error('Could not make that the cover photo.'))
      .mockImplementation(async () => {
        live = [photo('p2', { isCover: true }), photo('p1')];
      });
    const region = renderManager();

    await user.click(await region.findByRole('button', { name: 'Make photo 2 the cover' }));
    expect(await region.findByRole('alert')).toHaveTextContent('Could not make that the cover photo.');
    await waitFor(() => expect(region.getByRole('button', { name: 'Make photo 2 the cover' })).toHaveFocus());

    await user.click(region.getByRole('button', { name: 'Make photo 2 the cover' }));
    expect(cover).toHaveBeenLastCalledWith('l-1', 'p2');
    await waitFor(() => expect(region.getByRole('img', { name: '2 BHK, photo 1' })).toHaveAttribute('src', '/p2'));
    await waitFor(() => expect(region.getByRole('button', { name: 'Remove photo 1' })).toHaveFocus());
  });

  test('counts the files as they go up, and Cancel stops the rest', async () => {
    const user = userEvent.setup();
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    const upload = vi.spyOn(listingsApi, 'uploadListingPhoto').mockImplementation(
      (_listing, _file, options) =>
        new Promise((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const region = renderManager();

    await user.upload(await region.findByLabelText('Add photos'), [
      new File(['a'], 'a.png', { type: 'image/png' }),
      new File(['b'], 'b.png', { type: 'image/png' }),
    ]);
    expect(region.getByRole('status')).toHaveTextContent('Uploading 1 of 2 (0% done)');
    await user.click(region.getByRole('button', { name: 'Cancel upload' }));

    expect(await region.findByRole('alert')).toHaveTextContent('Upload cancelled.');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  test('loads the pictures only as they come into view', async () => {
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([photo('p1'), photo('f1', { kind: 'floor_plan' })]);
    const region = renderManager();

    for (const picture of await region.findAllByRole('img')) expect(picture).toHaveAttribute('loading', 'lazy');
  });
});
