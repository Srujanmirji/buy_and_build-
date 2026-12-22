import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ReactElement } from 'react';

import { ProfileForm } from '../features/account/components/ProfileForm';
import { AccountLayout } from '../features/account/routes/AccountLayout';
import { BasicDetailsForm } from '../features/auth/components/BasicDetailsForm';
import { LoginForm } from '../features/auth/components/LoginForm';
import { SellerOnboardingLanding } from '../features/seller/components/SellerOnboardingLanding';
import { SignInDialog } from '../shared/components/SignInDialog';
import * as profileApi from '../features/account/profile.api';

/**
 * What the site says must be true at launch: buyers compare and enquire, and
 * nobody orders, pays or gets a delivery through us (DECISIONS.md, 14 Dec 2026).
 */
const show = (page: ReactElement) => render(<MemoryRouter>{page}</MemoryRouter>).container;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('signing in', () => {
  test('says who the number is shared with, and links to the Terms and Privacy Policy', () => {
    const page = show(<LoginForm onLoginSuccess={() => undefined} />);

    expect(page).toHaveTextContent('put you in touch with the people you contact');
    expect(page).not.toHaveTextContent(/nothing else|orders/i);
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
  });

  test('links to both over a listing too', () => {
    // jsdom has no showModal; the closed dialog's content is still in the page.
    show(<SignInDialog isOpen={false} onClose={() => undefined} title="Sign in" onSignedIn={() => undefined} />);

    expect(screen.getByRole('link', { name: 'Terms', hidden: true })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy Policy', hidden: true })).toHaveAttribute('href', '/privacy');
  });
});

test('the seller page speaks to all of India and promises no staffed hours', () => {
  const page = show(
    <SellerOnboardingLanding onStartSelling={() => undefined} onContinueApplication={() => undefined} />,
  );

  expect(page).toHaveTextContent('Material sellers across India');
  expect(page).toHaveTextContent('Buy N Build');
  expect(page).not.toHaveTextContent(/Hubballi|Buy & Build|9 AM/);
});

test('the profile offers no delivery choices while ordering is closed', async () => {
  vi.spyOn(profileApi, 'fetchProfile').mockResolvedValue({
    id: 'u1',
    phone: '+919876543210',
    fullName: 'Ravi',
    whatsappNotifications: true,
    deliverySpeed: 'standard',
  } as Awaited<ReturnType<typeof profileApi.fetchProfile>>);
  show(<ProfileForm />);

  const form = await screen.findByTestId('profile-form');
  expect(form).not.toHaveTextContent(/deliver|order|invoice|WhatsApp/i);
});

test('the first sign-in form asks for details without mentioning deliveries or invoices', () => {
  const page = show(<BasicDetailsForm onSaved={() => undefined} onSkip={() => undefined} continueLabel="Continue" />);

  expect(page).toHaveTextContent('Never shown to anyone');
  expect(page).not.toHaveTextContent(/deliver|order|invoice|receipt/i);
});

test('the account has no Orders tab while ordering is closed', () => {
  show(
    <Routes>
      <Route path="/" element={<AccountLayout />} />
    </Routes>,
  );

  expect(screen.getByRole('link', { name: 'Profile' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
});
