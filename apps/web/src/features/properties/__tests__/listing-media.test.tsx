import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { ListingMedia } from '../components/ListingGallery';

const PHOTOS = [{ id: 'p1', url: '/photos/1.jpg' }];

describe('photos and video on a listing', () => {
  it('shows just the photos when there is no video', () => {
    render(<ListingMedia title="2 BHK" photos={PHOTOS} video={null} />);
    expect(screen.queryByRole('button', { name: 'Video' })).not.toBeInTheDocument();
  });

  it('starts only the main photo from the page head, not tiles a phone never shows', () => {
    const photos = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `p${n}`, url: `/photos/${n}.jpg` }));
    const html = renderToString(<ListingMedia title="2 BHK" photos={photos} video={null} />);
    expect(html.match(/rel="preload"[^>]*/g)).toEqual([expect.stringContaining('/photos/1.jpg')]);
  });

  it('lets the screen pick the size of the main photo, asked for first and alike in both layouts', () => {
    const url = '/v1/listings/photos/f9f85110-c321-4141-aa7a-0d4d9adc2035';
    const photos = [url, url.replace('f9f', 'a9f')].map((at, n) => ({ id: `p${n}`, url: at }));
    const { container } = render(<ListingMedia title="2 BHK" photos={photos} video={null} />);
    const [swiped, next] = container.querySelectorAll('.property-gallery-swipe img');
    const cover = container.querySelector('.property-gallery-mosaic img');
    for (const main of [swiped, cover]) {
      expect(main).toHaveAttribute('srcset', `${url}?w=480 480w, ${url}?w=1600 1600w`);
      expect(main).toHaveAttribute('sizes', '100vw');
      expect(main).toHaveAttribute('fetchpriority', 'high');
      expect(main).not.toHaveAttribute('loading');
    }
    expect(next).toHaveAttribute('loading', 'lazy');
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
