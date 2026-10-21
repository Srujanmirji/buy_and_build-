import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { RevealContactCard } from '../components/RevealContactCard';
import * as otp from '../api/otp-auth.api';
import * as reveals from '../api/reveals.api';
import { clearSession } from '../stores/session.store';

/**
 * Signing in to see a number happens over the listing, not on /auth, and the
 * number follows without a second click.
 */
const SESSION = {
  user: {
    id: 'u1',
    phone: '+919876543210',
    fullName: 'Ravi',
    role: 'buyer',
    buyerRole: 'home_builder',
    isOnboarded: true,
  },
  onboardingRequired: false,
  token: null,
};

function renderCard() {
  return render(
    <MemoryRouter>
      <RevealContactCard
        subjectType="listing"
        subjectCode="PROP-2026-000001"
        redirectTo="/properties/PROP-2026-000001#contact"
        heading="Contact the seller"
        signInPrompt="Sign in to see the owner's number"
      />
    </MemoryRouter>,
  );
}

describe('the sign-in pop-up on a listing', () => {
  beforeEach(() => {
    clearSession();
    vi.spyOn(otp, 'checkOtpAllowance').mockResolvedValue({ allowed: true } as never);
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined);
    vi.spyOn(otp, 'verifyPhoneOtp').mockResolvedValue(SESSION as never);
    vi.spyOn(reveals, 'revealContact').mockResolvedValue({
      phone: '+91 98450 12345',
      revealsRemaining: 4,
    } as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
  });

  test('without its script, the button is still a link to the sign-in page', () => {
    renderCard();

    expect(screen.getByRole('link', { name: "Sign in to see the owner's number" })).toHaveAttribute(
      'href',
      `/auth?redirect=${encodeURIComponent('/properties/PROP-2026-000001#contact')}`,
    );
  });

  test('signing in opens over the page, worded for the action, and the number follows', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('link', { name: "Sign in to see the owner's number" }));
    const dialog = screen.getByRole('dialog', { name: "Sign in to see the owner's number" });
    expect(dialog).toHaveAttribute('open');

    const continueButton = screen.getByRole('button', { name: 'Continue' });
    expect(continueButton).toBeDisabled();

    await user.type(screen.getByLabelText('Phone number'), '98450 12345');
    expect(continueButton).toBeEnabled();
    await user.click(continueButton);

    await waitFor(() => expect(otp.sendPhoneOtp).toHaveBeenCalledWith('9845012345'));
    expect(otp.checkOtpAllowance).toHaveBeenCalledBefore(vi.mocked(otp.sendPhoneOtp));
    expect(await screen.findByText(/Enter the code sent to/)).toHaveTextContent('+91 9845012345');

    for (const [index, digit] of [...'123456'].entries()) {
      await user.type(screen.getByLabelText(`Digit ${index + 1}`), digit);
    }

    expect(await screen.findByTestId('revealed-contact')).toHaveTextContent('+91 98450 12345');
    expect(reveals.revealContact).toHaveBeenCalledWith('listing', 'PROP-2026-000001');
    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open');
  });

  test('a number that cannot be a mobile never enables Continue', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('link', { name: /Sign in to see/ }));
    await user.type(screen.getByLabelText('Phone number'), '1234567890');

    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  test('closing it signs nobody in and reveals nothing', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('link', { name: /Sign in to see/ }));
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open');
    expect(reveals.revealContact).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: /Sign in to see/ })).toBeInTheDocument();
  });
});
