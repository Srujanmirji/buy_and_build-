import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import * as postAgain from '../../lib/post-again';
import { PostAgainButton } from '../PostAgainButton';

const LISTING = { id: 'old-1', listingCode: 'PROP-1', title: '2 BHK in Vidyanagar', reviewerFeedback: 'Photos were blurry.' };

function Where() {
  const location = useLocation();
  return (
    <p data-testid="where">
      {location.pathname}{location.search} {JSON.stringify(location.state)}
    </p>
  );
}

function renderButton() {
  render(
    <MemoryRouter initialEntries={['/account/listings']}>
      <Routes>
        <Route path="/account/listings" element={<PostAgainButton listing={LISTING} />} />
        <Route path="/properties/post" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('post again', () => {
  test('starts one draft and opens the post form on it with the staff reason', async () => {
    const start = vi.spyOn(postAgain, 'startPostAgain').mockResolvedValue('new-9');
    renderButton();
    const button = screen.getByRole('button', { name: /post again with these details/i });

    await userEvent.setup().dblClick(button);

    const where = await screen.findByTestId('where');
    expect(where).toHaveTextContent('/properties/post?draft=new-9');
    expect(where).toHaveTextContent('"listingCode":"PROP-1"');
    expect(where).toHaveTextContent('Photos were blurry.');
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith('old-1');
  });

  test('says so, and can be tried again, when the draft could not be started', async () => {
    const start = vi.spyOn(postAgain, 'startPostAgain').mockRejectedValue(new Error('Server is down.'));
    renderButton();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /post again with these details/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Server is down.');
    await waitFor(() => expect(screen.getByRole('button', { name: /post again/i })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: /post again/i }));
    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
  });
});
