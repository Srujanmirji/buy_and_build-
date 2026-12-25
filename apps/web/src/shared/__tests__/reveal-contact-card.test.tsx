import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { RevealContactCard } from '../components/RevealContactCard';
import * as reveals from '../api/reveals.api';
import { ApiError } from '../api/problem';
import { clearSession } from '../stores/session.store';
import { signInAsBuyer } from '../../test/sessionTestUtils';
import App from '../../root';

/** A listing's second number, and an owner who has asked agents not to call (PR 6b). */
function renderCard() {
  render(
    <MemoryRouter>
      <RevealContactCard subjectType="listing" subjectCode="PROP-1" redirectTo="/properties/PROP-1" heading="Contact the owner" />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSession();
});

describe('revealing a listing\'s contact', () => {
  test('shows the second number as its own call link, labelled "Also"', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(reveals, 'revealContact').mockResolvedValue({
      subjectType: 'listing',
      subjectCode: 'PROP-1',
      name: 'Ravi',
      phone: '+919800000201',
      secondaryPhone: '+919845012345',
      revealsRemaining: 4,
      wasAlreadyRevealed: false,
    });
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    expect(await screen.findByRole('link', { name: '+919800000201' })).toHaveAttribute('href', 'tel:+919800000201');
    expect(screen.getByRole('link', { name: '+919845012345' })).toHaveAttribute('href', 'tel:+919845012345');
    expect(screen.getByText(/^Also/)).toBeInTheDocument();
  });

  test('shows no second link when there is none', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(reveals, 'revealContact').mockResolvedValue({
      subjectType: 'listing',
      subjectCode: 'PROP-1',
      name: 'Ravi',
      phone: '+919800000201',
      revealsRemaining: 4,
      wasAlreadyRevealed: false,
    });
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    await screen.findByRole('link', { name: '+919800000201' });
    expect(screen.queryByText(/^Also/)).not.toBeInTheDocument();
  });

  test('an agent is told plainly that this owner asked not to be contacted by agents', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(reveals, 'revealContact').mockRejectedValue(
      new ApiError(403, 'The owner of this property has asked not to be contacted by agents or builders.', 'OWNER_PREFERS_NO_AGENTS'),
    );
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This owner has asked not to be contacted by agents.');
  });
});

/** A number belongs to one subject and to the person who asked for it. */
describe('a number already on screen', () => {
  const card = (subjectCode: string) => (
    <MemoryRouter>
      <RevealContactCard subjectType="listing" subjectCode={subjectCode} redirectTo={`/properties/${subjectCode}`} heading="Contact the owner" />
    </MemoryRouter>
  );

  async function reveal() {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(reveals, 'revealContact').mockResolvedValue({
      subjectType: 'listing',
      subjectCode: 'PROP-1',
      name: 'Ravi',
      phone: '+919800000201',
      revealsRemaining: 4,
      wasAlreadyRevealed: false,
    });
    const view = render(card('PROP-1'));
    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));
    await screen.findByTestId('revealed-contact');
    return view;
  }

  test('is not carried to the next listing', async () => {
    const { rerender } = await reveal();

    rerender(card('PROP-2'));

    expect(screen.queryByTestId('revealed-contact')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reveal contact number' })).toBeInTheDocument();
  });

  test('goes when the session ends', async () => {
    await reveal();

    act(() => clearSession());

    expect(screen.queryByTestId('revealed-contact')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in to see the contact number' })).toBeInTheDocument();
  });

  test('is not shown to another account signed in since', async () => {
    await reveal();

    act(() => {
      signInAsBuyer({ id: 'user-test-2' });
    });

    expect(screen.queryByTestId('revealed-contact')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reveal contact number' })).toBeInTheDocument();
  });
});

describe('a session that ends during the visit', () => {
  test('a refused reveal turns the button into the sign-in link', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    let hasEnded = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        hasEnded
          ? new Response(
              JSON.stringify({ type: 'about:blank', title: 'Unauthorized', status: 401, code: 'SESSION_INVALID' }),
              { status: 401 },
            )
          : new Response('{}', { status: 200 }),
      ),
    );
    // The card under the real root, which is what listens for a refused session.
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<App />}>
            <Route
              path="/"
              element={
                <RevealContactCard subjectType="listing" subjectCode="PROP-1" redirectTo="/properties/PROP-1" heading="Contact the owner" />
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    hasEnded = true;

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    expect(await screen.findByRole('link', { name: 'Sign in to see the contact number' })).toBeInTheDocument();
  });
});
