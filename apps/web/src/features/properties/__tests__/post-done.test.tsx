import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { PostDone } from '../components/post/PostDone';
import type { PickedPhoto } from '../components/post/PhotosStep';

/** Just posted: where it is, how to share it, and what to do next. */
const LISTING = { id: 'l1', listingCode: 'PROP-2026-000009', title: '2 BHK in Vidyanagar' } as Listing;

const picked = (kind: PickedPhoto['kind']): PickedPhoto => ({
  id: crypto.randomUUID(),
  file: new File(['x'], 'x.png', { type: 'image/png' }),
  url: 'blob:x',
  kind,
  tag: null,
});

function renderDone(
  uploadedPhotos = 4,
  failedMedia: ('video' | 'voice-over')[] = [],
  failed: PickedPhoto[] = [],
) {
  render(
    <MemoryRouter>
      <PostDone
        listing={LISTING}
        uploadedPhotos={uploadedPhotos}
        failed={failed}
        failedMedia={failedMedia}
        isRetrying={false}
        onRetry={() => {}}
      />
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('after posting', () => {
  test('says the video did not go up, with a way to retry', () => {
    renderDone(4, ['video']);

    expect(screen.getByRole('alert')).toHaveTextContent('The video did not upload.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test('names floor plans apart from photos when they did not go up', () => {
    renderDone(4, ['voice-over'], [picked('photo'), picked('photo'), picked('floor_plan')]);

    expect(screen.getByRole('alert')).toHaveTextContent(
      '2 photos, one floor plan and the voice-over did not upload.',
    );
  });

  test('a floor plan alone is said with a capital', () => {
    renderDone(4, [], [picked('floor_plan')]);

    expect(screen.getByRole('alert')).toHaveTextContent('One floor plan did not upload.');
  });

  test('links to the listing and to managing it', () => {
    renderDone();

    expect(screen.getByRole('link', { name: 'See your listing' })).toHaveAttribute('href', '/properties/PROP-2026-000009');
    expect(screen.getByRole('link', { name: 'Manage your listings' })).toHaveAttribute('href', '/account/listings');
  });

  test('shares the listing on WhatsApp with its title and link', () => {
    renderDone();

    const href = screen.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href') ?? '';
    expect(decodeURIComponent(href)).toContain('2 BHK in Vidyanagar — http://localhost:3000/properties/PROP-2026-000009');
  });

  test('copies the link and says so', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderDone();

    await user.click(screen.getByRole('button', { name: 'Copy link' }));

    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/properties/PROP-2026-000009');
    expect(screen.getByText('Link copied.')).toBeInTheDocument();
  });

  test('suggests more photos only when there are few', () => {
    renderDone(1);
    expect(screen.getByText('Add more photos.')).toBeInTheDocument();
  });
});
