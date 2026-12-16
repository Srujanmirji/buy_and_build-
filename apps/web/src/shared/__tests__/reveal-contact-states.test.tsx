import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { RevealContactCard } from '../components/RevealContactCard';
import * as reveals from '../api/reveals.api';
import { ApiError } from '../api/problem';
import { clearSession } from '../stores/session.store';
import { signInAsBuyer } from '../../test/sessionTestUtils';

/** The states of the contact card that reveal-contact-card.test.tsx does not cover. */
function renderCard() {
  render(
    <MemoryRouter>
      <RevealContactCard subjectType="listing" subjectCode="PROP-1" redirectTo="/properties/PROP-1" heading="Contact the owner" />
    </MemoryRouter>,
  );
}

const revealed = (revealsRemaining: number, wasAlreadyRevealed = false) => ({
  subjectType: 'listing' as const,
  subjectCode: 'PROP-1',
  name: 'Ravi',
  phone: '+919800000201',
  revealsRemaining,
  wasAlreadyRevealed,
});

afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
});

describe('the reveal card', () => {
  test('locked, signed out: offers sign-in, shows no number and calls nothing', () => {
    const reveal = vi.spyOn(reveals, 'revealContact');
    renderCard();

    expect(screen.getByRole('link', { name: 'Sign in to see the contact number' })).toHaveAttribute(
      'href',
      '/auth?redirect=%2Fproperties%2FPROP-1',
    );
    expect(screen.queryByRole('button', { name: 'Reveal contact number' })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.getByText(/shares your name and number with the owner/)).toBeInTheDocument();
    expect(reveal).not.toHaveBeenCalled();
  });

  test('signed in: reveals the number as a call link and says how many reveals are left', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const reveal = vi.spyOn(reveals, 'revealContact').mockResolvedValue(revealed(4));
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    expect(await screen.findByRole('link', { name: '+919800000201' })).toHaveAttribute('href', 'tel:+919800000201');
    expect(screen.getByText('4 reveals left this month.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reveal contact number' })).not.toBeInTheDocument();
    expect(reveal).toHaveBeenCalledWith('listing', 'PROP-1');
  });

  test('says "1 reveal left" in the singular', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(reveals, 'revealContact').mockResolvedValue(revealed(1));
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    expect(await screen.findByText('1 reveal left this month.')).toBeInTheDocument();
  });

  test('exhausted allowance: shows the refusal, no number, and keeps the button for later', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(reveals, 'revealContact').mockRejectedValue(
      new ApiError(429, 'You have used all your reveals for this month.', 'REVEAL_LIMIT_REACHED'),
    );
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Reveal contact number' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You have used all your reveals for this month.');
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Reveal contact number' })).toBeEnabled();
  });
});
