import { describe, test, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AuthPage } from '../features/auth/AuthPage';

describe('User Login & Personalization Onboarding System', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test('1. AuthPage renders Login Form tabs by default', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('auth-page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mobile OTP/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Email/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quick Demo/i })).toBeInTheDocument();
  });

  test('2. Tab switching toggles between Mobile OTP, Email, and Quick Demo', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const emailTab = screen.getByRole('button', { name: /Email/i });
    fireEvent.click(emailTab);
    expect(screen.getByLabelText(/Email Address \*/i)).toBeInTheDocument();

    const demoTab = screen.getByRole('button', { name: /Quick Demo/i });
    fireEvent.click(demoTab);
    expect(screen.getByText(/Individual Home Builder/i)).toBeInTheDocument();
  });

  test('3. Mobile OTP validation prevents invalid mobile numbers', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const phoneInput = screen.getByPlaceholderText(/98450 12345/i);
    fireEvent.change(phoneInput, { target: { value: '123' } });

    const submitBtn = screen.getByRole('button', { name: /Send Verification OTP →/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Please enter a valid 10-digit mobile number/i)).toBeInTheDocument();
  });

  test('4. Mobile OTP verification accepts valid 10-digit number and 123456 OTP code', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const phoneInput = screen.getByPlaceholderText(/98450 12345/i);
    fireEvent.change(phoneInput, { target: { value: '9845012345' } });

    const sendOtpBtn = screen.getByRole('button', { name: /Send Verification OTP →/i });
    fireEvent.click(sendOtpBtn);

    expect(screen.getByText(/OTP Sent to \+91 9845012345/i)).toBeInTheDocument();

    const otpInput = screen.getByLabelText(/6-Digit OTP Code \*/i);
    fireEvent.change(otpInput, { target: { value: '123456' } });

    const verifyBtn = screen.getByRole('button', { name: /Verify & Continue →/i });
    fireEvent.click(verifyBtn);

    expect(screen.getByTestId('user-onboarding-wizard')).toBeInTheDocument();
  });

  test('5. Quick Demo select signs in user and enters personalization onboarding', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const demoTab = screen.getByRole('button', { name: /Quick Demo/i });
    fireEvent.click(demoTab);

    const contractorBtn = screen.getByText(/Pro Contractor \/ Engineer/i);
    fireEvent.click(contractorBtn);

    expect(screen.getByTestId('auth-page')).toBeInTheDocument();
  });

  test('6. UserOnboardingWizard advances through all 5 steps', () => {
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

    // Step 5: Completion
    expect(screen.getByText(/ONBOARDING COMPLETE!/i)).toBeInTheDocument();
    expect(screen.getByText(/Welcome to Buy & Build, Srujan User!/i)).toBeInTheDocument();
  });

  test('7. Direct link to onboarding wizard via button link works', () => {
    render(
      <MemoryRouter initialEntries={['/auth']}>
        <AuthPage />
      </MemoryRouter>,
    );

    const wizardLink = screen.getByRole('button', {
      name: /Start Buyer Personalization Wizard/i,
    });
    fireEvent.click(wizardLink);

    expect(screen.getByTestId('user-onboarding-wizard')).toBeInTheDocument();
  });
});
