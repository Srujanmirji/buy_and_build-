import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { RevealContactCard } from '../components/RevealContactCard';
import * as reveals from '../api/reveals.api';
import { ApiError } from '../api/problem';
import { clearSession } from '../stores/session.store';
import { signInAsBuyer } from '../../test/sessionTestUtils';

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
