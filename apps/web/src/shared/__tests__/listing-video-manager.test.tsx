import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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

    expect(upload).toHaveBeenCalledWith('lst-1', expect.any(File), expect.any(Function), 'video');
    expect(await screen.findByLabelText('Replace video')).toBeInTheDocument();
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
