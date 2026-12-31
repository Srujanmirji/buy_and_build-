import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as api from '../api/listings.api';
import { ListingVideoManager } from '../components/ListingVideoManager';

afterEach(() => vi.restoreAllMocks());

describe('adding a video to a listing', () => {
  it('uploads an MP4 and shows it', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchListingVideo').mockResolvedValue(null);
    const upload = vi.spyOn(api, 'uploadListingVideo').mockResolvedValue({
      id: 'v1',
      url: '/v1/listings/videos/v1',
      contentType: 'video/mp4',
    });
    render(<ListingVideoManager listingId="lst-1" />);

    const input = await screen.findByLabelText('Add a video');
    await user.upload(input, new File(['x'], 'walk.mp4', { type: 'video/mp4' }));

    expect(upload).toHaveBeenCalledWith('lst-1', expect.any(File), expect.any(Function), 'video', expect.any(AbortSignal));
    expect(await screen.findByLabelText('Replace video')).toBeInTheDocument();
  });

  it('offers no Cancel while the server finishes the upload', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchListingVideo').mockResolvedValue(null);
    vi.spyOn(api, 'uploadListingVideo').mockImplementation((_id, _file, onProgress) => {
      onProgress(1);
      return new Promise<never>(() => undefined);
    });
    render(<ListingVideoManager listingId="lst-1" />);

    await user.upload(await screen.findByLabelText('Add a video'), new File(['x'], 'walk.mp4', { type: 'video/mp4' }));

    expect(await screen.findByText('Finishing…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel upload' })).not.toBeInTheDocument();
  });

  it('refuses a video over 50MB before sending a byte', async () => {
    const user = userEvent.setup({ applyAccept: false });
    vi.spyOn(api, 'fetchListingVideo').mockResolvedValue(null);
    const upload = vi.spyOn(api, 'uploadListingVideo');
    render(<ListingVideoManager listingId="lst-1" />);

    const big = new File(['x'], 'long.mp4', { type: 'video/mp4' });
    Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 });
    await user.upload(await screen.findByLabelText('Add a video'), big);

    expect(await screen.findByRole('alert')).toHaveTextContent('The limit is 50MB');
    expect(upload).not.toHaveBeenCalled();
  });
});

describe('replacing or removing a listing\'s voice-over', () => {
  it('shows the one on the listing, replaces it, then removes it', async () => {
    const user = userEvent.setup();
    const fetch = vi.spyOn(api, 'fetchListingVideo').mockResolvedValue({
      id: 'a1',
      url: '/v1/listings/voice-overs/a1',
      contentType: 'audio/mpeg',
    });
    const upload = vi.spyOn(api, 'uploadListingVideo').mockResolvedValue({
      id: 'a2',
      url: '/v1/listings/voice-overs/a2',
      contentType: 'audio/mpeg',
    });
    const remove = vi.spyOn(api, 'removeListingVideo').mockResolvedValue();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<ListingVideoManager listingId="lst-1" media="voice-over" />);

    const input = await screen.findByLabelText('Replace voice-over');
    expect(fetch).toHaveBeenCalledWith('lst-1', 'voice-over');
    await user.upload(input, new File(['x'], 'tour.mp3', { type: 'audio/mpeg' }));
    expect(upload).toHaveBeenCalledWith('lst-1', expect.any(File), expect.any(Function), 'voice-over', expect.any(AbortSignal));

    // There from the start, but off until the new file is in.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove voice-over' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Remove voice-over' }));
    expect(remove).toHaveBeenCalledWith('lst-1', 'voice-over');
    expect(await screen.findByLabelText('Add a voice-over')).toBeInTheDocument();
  });
});
