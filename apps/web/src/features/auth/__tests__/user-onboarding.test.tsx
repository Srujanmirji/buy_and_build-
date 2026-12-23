import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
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

vi.mock('../../../shared/api/geo.api', () => ({
  lookupPincode: vi.fn().mockResolvedValue({
    pincode: '580029',
    district: 'Dharwad',
    state: 'Karnataka',
    isDeliverable: true,
  }),
}));

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

/** The one screen, filled in: the pincode fills in the city and state. */
async function fillDetails() {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Srujan User' } });
  fireEvent.change(screen.getByLabelText('Email (optional)'), { target: { value: 'srujan@example.com' } });
  fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '580029' } });
  fireEvent.change(screen.getByLabelText('House, street and area (optional)'), {
    target: { value: '12, 3rd Cross, Vidyanagar' },
  });
  expect(await screen.findByText('Dharwad, Karnataka')).toBeInTheDocument();
}

describe('User Login & Personalization Onboarding System', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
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
    // The "Verified" frame holds for 900 ms before the hand-off. On real
    // timers that ate nearly all of findBy's 1 s, so a busy machine failed it.
    // Stepped on the test's clock below instead.
    vi.useFakeTimers({ shouldAdvanceTime: true });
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
    // Stepped rather than jumped: the pause is set by an effect that may not
    // have run yet when the frame first shows.
    for (let step = 0; step < 20 && !screen.queryByTestId('basic-details-form'); step += 1) {
      await act(() => vi.advanceTimersByTimeAsync(100));
    }
    expect(await screen.findByTestId('basic-details-form')).toBeInTheDocument();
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

  test('6. One screen asks for name, email and address — not a goal or interests', async () => {
    const { completeOnboarding } = await import('../onboarding.api');
    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
        <Where />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/primary goal|What brings you|interested in/i)).not.toBeInTheDocument();
    await fillDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/account'));
    expect(completeOnboarding).toHaveBeenCalledWith({
      fullName: 'Srujan User',
      email: 'srujan@example.com',
      city: 'Dharwad',
      pincode: '580029',
      addressLine: '12, 3rd Cross, Vidyanagar',
    });
  });

  test('the pincode fills in the city people know, not its postal district', async () => {
    const { completeOnboarding } = await import('../onboarding.api');
    const { lookupPincode } = await import('../../../shared/api/geo.api');
    vi.mocked(lookupPincode).mockResolvedValueOnce({
      pincode: '201301',
      district: 'Gautam Buddha Nagar',
      city: 'Noida',
      state: 'Uttar Pradesh',
      isDeliverable: true,
      localities: [],
    });
    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Srujan User' } });
    fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '201301' } });
    expect(await screen.findByText('Noida, Uttar Pradesh')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() =>
      expect(completeOnboarding).toHaveBeenLastCalledWith({ fullName: 'Srujan User', city: 'Noida', pincode: '201301' }),
    );
  });

  test('the details can be skipped, and nothing is saved', async () => {
    const { completeOnboarding } = await import('../onboarding.api');
    vi.mocked(completeOnboarding).mockClear();
    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
        <Where />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(screen.getByTestId('where')).toHaveTextContent('/account');
    expect(completeOnboarding).not.toHaveBeenCalled();
  });

  test('saving goes back to the page that sent you here', async () => {
    render(
      <MemoryRouter
        initialEntries={[`/auth?mode=onboarding&redirect=${encodeURIComponent('/properties/post?step=details')}`]}
      >
        <AuthPage />
        <Where />
      </MemoryRouter>,
    );

    await fillDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue where you left off' }));

    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/properties/post?step=details'),
    );
  });

  test('8. Not saved means not finished: the error shows and you stay', async () => {
    const { completeOnboarding } = await import('../onboarding.api');
    vi.mocked(completeOnboarding).mockRejectedValueOnce(new Error('Your session has expired'));
    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
        <Where />
      </MemoryRouter>,
    );

    await fillDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired');
    expect(screen.getByTestId('where')).toHaveTextContent('/auth');
    expect(screen.getByLabelText('Full name')).toHaveValue('Srujan User');
  });

  test('a name and a pincode we found are needed; email must look like one', async () => {
    render(
      <MemoryRouter initialEntries={['/auth?mode=onboarding']}>
        <AuthPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email (optional)'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));

    expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
    expect(screen.getByText('Enter the 6-digit pincode.')).toBeInTheDocument();
    expect(screen.getByText(/Enter an email like/)).toBeInTheDocument();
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
    expect(screen.queryByTestId('basic-details-form')).not.toBeInTheDocument();
  });
});
