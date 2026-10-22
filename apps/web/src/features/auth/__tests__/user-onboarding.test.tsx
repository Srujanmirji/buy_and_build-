import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { AuthPage } from '../routes/AuthPage';

vi.mock('../onboarding.api', () => ({
  completeOnboarding: vi.fn().mockResolvedValue({
    onboardingRequired: false,
    user: {
      id: '33333333-3333-4333-8333-333333333333',
      phone: '+919845012345',
      fullName: 'Srujan User',
      role: 'buyer',
      buyerRole: 'home_builder',
      isOnboarded: true,
    },
  }),
}));

vi.mock('../../../shared/api/otp-auth.api', () => ({
  // Sign-in asks the server whether a code may be sent before sending one.
  checkOtpAllowance: vi.fn().mockResolvedValue(undefined),
  retryPhoneOtp: vi.fn().mockResolvedValue(undefined),
  sendPhoneOtp: vi.fn().mockResolvedValue(undefined),
  verifyPhoneOtp: vi.fn().mockResolvedValue({
    onboardingRequired: true,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      phone: '+919845012345',
      role: 'buyer',
      isOnboarded: false,
    },
  }),
}));

describe('User Login & Personalization Onboarding System', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test('1. AuthPage offers phone entry and nothing else', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('auth-page')).toBeInTheDocument();
    expect(screen.getByLabelText(/Mobile number/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Send verification code/i })).toBeInTheDocument();
  });

  // Each of these used to sign a fixture user straight in without an OTP, so
  // they were three unauthenticated ways past the login. If any comes back,
  // this fails.
  test('2. No route into the app bypasses the OTP', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /Quick Demo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Email$/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Password/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Google/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /WhatsApp/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Individual Home Builder/i)).not.toBeInTheDocument();
  });

  test('3. Mobile OTP validation prevents invalid mobile numbers', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const phoneInput = screen.getByPlaceholderText(/98450 12345/i);
    fireEvent.change(phoneInput, { target: { value: '123' } });

    const submitBtn = screen.getByRole('button', { name: /Send verification code/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Please enter a valid 10-digit mobile number/i)).toBeInTheDocument();
  });

  test('4. Mobile OTP verification accepts a valid MSG91 verification', async () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const phoneInput = screen.getByPlaceholderText(/98450 12345/i);
    fireEvent.change(phoneInput, { target: { value: '9845012345' } });

    const sendOtpBtn = screen.getByRole('button', { name: /Send verification code/i });
    fireEvent.click(sendOtpBtn);

    expect(await screen.findByText(/\+91 9845012345/i)).toBeInTheDocument();

    // Pasting the code into the first box fills all six and auto-submits, so
    // there is no Verify click here by design.
    fireEvent.change(screen.getByLabelText(/Digit 1/i), { target: { value: '123456' } });

    expect(await screen.findByTestId('otp-verified')).toBeInTheDocument();
    expect(await screen.findByTestId('user-onboarding-wizard')).toBeInTheDocument();
  });

  test('5. A returning, onboarded user skips the wizard entirely', async () => {
    const { verifyPhoneOtp } = await import('../../../shared/api/otp-auth.api');
    vi.mocked(verifyPhoneOtp).mockResolvedValueOnce({
      onboardingRequired: false,
      user: {
        id: '22222222-2222-4222-8222-222222222222',
        phone: '+919845012345',
        fullName: 'Returning Buyer',
        role: 'buyer',
        isOnboarded: true,
      },
    });

    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Mobile number/i), {
      target: { value: '9845012345' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send verification code/i }));

    // Pasting the whole code into the first box fills all six and auto-submits.
    fireEvent.change(await screen.findByLabelText(/Digit 1/i), {
      target: { value: '123456' },
    });

    // Navigated away rather than shown the wizard.
    await waitFor(() =>
      expect(screen.queryByTestId('user-onboarding-wizard')).not.toBeInTheDocument(),
    );
  });

  test('6. UserOnboardingWizard advances through all 5 steps', async () => {
    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('user-onboarding-wizard')).toBeInTheDocument();
    expect(screen.getAllByText(/STEP 1 OF 5/i)[0]).toBeInTheDocument();

    // Step 1 -> Step 2
    const continueBtn1 = screen.getByRole('button', { name: /Continue →/i });
    fireEvent.click(continueBtn1);

    expect(screen.getAllByText(/STEP 2 OF 5/i)[0]).toBeInTheDocument();

    // Step 2 -> Step 3
    const continueBtn2 = screen.getByRole('button', { name: /Continue →/i });
    fireEvent.click(continueBtn2);

    expect(screen.getAllByText(/STEP 3 OF 5/i)[0]).toBeInTheDocument();

    // Step 3 -> Step 4
    const continueBtn3 = screen.getByRole('button', { name: /Continue →/i });
    fireEvent.click(continueBtn3);

    expect(screen.getAllByText(/STEP 4 OF 5/i)[0]).toBeInTheDocument();

    // Fill Full Name for Step 4
    const nameInput = screen.getByLabelText(/Full Legal Name \*/i);
    fireEvent.change(nameInput, { target: { value: 'Srujan User' } });

    const reviewBtn = screen.getByRole('button', { name: /Review & Complete →/i });
    fireEvent.click(reviewBtn);

    // Step 5 only appears once the answers are actually saved server-side.
    expect(await screen.findByText(/ONBOARDING COMPLETE!/i)).toBeInTheDocument();
    expect(screen.getByText(/Welcome to Buy & Build, Srujan User!/i)).toBeInTheDocument();
  });

  test('finishing the wizard goes back to the page that sent you to it', async () => {
    function Where() {
      const { pathname, search } = useLocation();
      return <p data-testid="where">{pathname + search}</p>;
    }
    render(
      <MemoryRouter
        initialEntries={[`/auth?mode=onboarding&redirect=${encodeURIComponent('/properties/post?step=details')}`]}
      >
        <AuthPage />
        <Where />
      </MemoryRouter>,
    );

    for (let step = 0; step < 3; step += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    }
    fireEvent.change(screen.getByLabelText(/Full Legal Name \*/i), { target: { value: 'Srujan User' } });
    fireEvent.click(screen.getByRole('button', { name: /Review & Complete →/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue where you left off →' }));

    expect(screen.getByTestId('where')).toHaveTextContent('/properties/post?step=details');
  });

  // The bug this guards: the wizard used to fabricate a user and report success
  // without persisting anything, so is_onboarded stayed false in the database
  // and the next sign-in put the user straight back through it.
  test('8. Completion is not claimed when the server rejects the save', async () => {
    const { completeOnboarding } = await import('../onboarding.api');
    vi.mocked(completeOnboarding).mockRejectedValueOnce(new Error('Your session has expired'));

    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    fireEvent.change(screen.getByLabelText(/Full Legal Name \*/i), {
      target: { value: 'Srujan User' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review & Complete →/i }));

    expect(await screen.findByText(/Your session has expired/i)).toBeInTheDocument();
    expect(screen.queryByText(/ONBOARDING COMPLETE!/i)).not.toBeInTheDocument();
  });

  // Onboarding is only reachable after a verified sign-in now: there is nothing
  // to personalise for someone we cannot identify.
  test('7. The wizard is no longer reachable before signing in', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole('button', { name: /Start Buyer Personalization Wizard/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('user-onboarding-wizard')).not.toBeInTheDocument();
  });
});
