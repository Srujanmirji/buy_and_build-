import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ListingMedia } from '../components/ListingGallery';

const PHOTOS = [{ id: 'p1', url: '/photos/1.jpg' }];

describe('photos and video on a listing', () => {
  it('shows just the photos when there is no video', () => {
    render(<ListingMedia title="2 BHK" photos={PHOTOS} video={null} />);
    expect(screen.queryByRole('button', { name: 'Video' })).not.toBeInTheDocument();
  });

  it('switches to the video, playable from the listing', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ListingMedia title="2 BHK" photos={PHOTOS} video={{ url: '/v1/listings/videos/v1', contentType: 'video/mp4' }} />,
    );

    await user.click(screen.getByRole('button', { name: 'Video' }));

    expect(screen.getByRole('button', { name: 'Video' })).toHaveAttribute('aria-pressed', 'true');
    const source = container.querySelector('video source');
    expect(source).toHaveAttribute('src', '/v1/listings/videos/v1');
    expect(source).toHaveAttribute('type', 'video/mp4');
  });
});
