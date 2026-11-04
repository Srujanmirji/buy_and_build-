import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { PostDone } from '../components/post/PostDone';

/** Just posted: where it is, how to share it, and what to do next. */
const LISTING = { id: 'l1', listingCode: 'PROP-2026-000009', title: '2 BHK in Vidyanagar' } as Listing;

function renderDone(uploadedPhotos = 4, failedMedia: ('video' | 'voice-over')[] = []) {
  render(
    <MemoryRouter>
      <PostDone
        listing={LISTING}
        uploadedPhotos={uploadedPhotos}
        failed={[]}
        failedMedia={failedMedia}
        isRetrying={false}
        onRetry={() => {}}
      />
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('after posting', () => {
  test('says which of the video and voice-over did not go up, with a way to retry', () => {
    renderDone(4, ['video', 'voice-over']);

    expect(screen.getByRole('alert')).toHaveTextContent('The video and the voice-over did not upload.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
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
