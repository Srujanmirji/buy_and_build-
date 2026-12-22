import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LoginForm } from '../components/LoginForm';
import * as otp from '../../../shared/api/otp-auth.api';

const session = (role: 'buyer' | 'agent' | 'admin' | 'driver') => ({
  user: {
    id: 'u1',
    phone: '+919876543210',
    fullName: 'Ravi',
    // Two different things have been called "role" here. This one is the
    // account role; `buyerRole` below is the buyer's own segment. Only the
    // segment used to survive sign-in, which is why nobody could be an admin.
    role,
    buyerRole: 'home_builder',
    isOnboarded: true,
  },
  onboardingRequired: false,
  token: null,
});

describe('the role sign-in hands onward', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(otp, 'checkOtpAllowance').mockResolvedValue({ allowed: true } as never);
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test.each(['admin', 'driver', 'agent', 'buyer'] as const)(
    'a %s is passed on as a %s, not flattened to buyer',
    async (role) => {
      vi.spyOn(otp, 'verifyPhoneOtp').mockResolvedValue(session(role) as never);
      const onLoginSuccess = vi.fn();
      vi.useFakeTimers({ shouldAdvanceTime: true });

      const { container } = render(<LoginForm onLoginSuccess={onLoginSuccess} />, { wrapper: MemoryRouter });

      const phone = container.querySelector('#phoneInput') as HTMLInputElement;
      fireEvent.change(phone, { target: { value: '9876543210' } });
      fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));

      // The OTP boxes appear once the code has been sent.
      const boxes = await waitFor(() => {
        const found = container.querySelectorAll('input[inputmode="numeric"]');
        if (found.length < 2) throw new Error('otp inputs not rendered yet');
        return found;
      });
      '123456'.split('').forEach((digit, i) => {
        const box = boxes[i + (boxes.length > 6 ? 1 : 0)] as HTMLInputElement | undefined;
        if (box) fireEvent.change(box, { target: { value: digit } });
      });

      // The hand-off waits out a 900 ms "Verified" frame. On real timers that
      // ate nearly all of waitFor's 1 s, and a busy machine failed it. So the
      // test's clock is stepped past it: stepped, not jumped, because the
      // pause is set by an effect that may not have run yet.
      for (let step = 0; step < 20 && onLoginSuccess.mock.calls.length === 0; step += 1) {
        await act(() => vi.advanceTimersByTimeAsync(100));
      }
      expect(onLoginSuccess).toHaveBeenCalled();
      expect(onLoginSuccess.mock.calls[0]?.[2]).toBe(role);
    },
  );
});

test('the customer sign-in points agents and promoters to their own login', () => {
  render(<LoginForm onLoginSuccess={vi.fn()} />, { wrapper: MemoryRouter });

  expect(screen.getByRole('link', { name: /login as agent \/ promoter/i })).toHaveAttribute(
    'href',
    '/agent/login',
  );
});
