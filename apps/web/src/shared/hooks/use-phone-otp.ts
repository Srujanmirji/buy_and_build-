import { useCallback, useEffect, useState } from 'react';
import type { SessionResponse } from '@buybuild/contracts/types';
import { mobileDigits } from '@buybuild/utils/formatters';
import type { UserProfile } from '../types/auth';
import {
  checkOtpAllowance,
  retryPhoneOtp,
  sendPhoneOtp,
  verifyPhoneOtp,
  verifyPhoneOtpToken,
} from '../api/otp-auth.api';

const RESEND_COOLDOWN_SECONDS = 30;

/** An Indian mobile number: ten digits, starting 6–9. */
export const isMobileNumber = (digits: string) => /^[6-9]\d{9}$/.test(digits);

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'OTP service could not complete the request. Please try again.';
}

export function toUserProfile(session: SessionResponse): UserProfile {
  return {
    id: session.user.id,
    name: session.user.fullName ?? 'Verified Buyer',
    phone: session.user.phone,
    email: '',
    role: session.user.buyerRole ?? 'home_builder',
    city: '',
    pincode: session.user.pincode ?? '',
    deliverySpeed: 'standard',
    interestedCategories: [],
    whatsappNotifications: false,
    isOnboarded: session.user.isOnboarded,
    createdAt: new Date().toISOString(),
  };
}

/**
 * The phone-OTP sign-in, without any of its looks.
 *
 * Shared by the sign-in page and the sign-in pop-up so both ask the server for
 * an allowance before every code, and neither can drift into skipping it.
 */
export function usePhoneOtp() {
  const [phone, setPhoneDigits] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  // Stable, so a caller can prefill the number from an effect.
  const setPhone = useCallback((raw: string) => setPhoneDigits(mobileDigits(raw)), []);

  const sendCode = async () => {
    if (!isMobileNumber(phone)) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      // Ask before sending. The server counts requests per number and network address.
      await checkOtpAllowance(phone);
      await sendPhoneOtp(phone);
      setOtpStep(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setIsSubmitting(false);
    }
  };

  /** The result, or null when the code or the step after it failed. Stays submitting on success. */
  const submit = async <T,>(code: string, step: () => Promise<T>): Promise<T | null> => {
    if (!/^\d{6}$/.test(code)) {
      setError('Please enter the 6-digit OTP sent to your phone');
      return null;
    }
    setError('');
    setIsSubmitting(true);
    try {
      return await step();
    } catch (cause) {
      setError(getErrorMessage(cause));
      setOtpCode('');
      setIsSubmitting(false);
      return null;
    }
  };

  /** Signs in: the session, or null when the code was wrong. */
  const verify = (code: string, rememberMe: boolean): Promise<SessionResponse | null> =>
    submit(code, () => verifyPhoneOtp(code, rememberMe));

  /**
   * Confirms something while already signed in: the code's access token is
   * handed to `use`, never exchanged for a new session.
   */
  const confirm = <T,>(code: string, use: (accessToken: string) => Promise<T>): Promise<T | null> =>
    submit(code, async () => use(await verifyPhoneOtpToken(code)));

  const resend = async () => {
    if (cooldown > 0) return;
    setError('');
    setIsSubmitting(true);
    try {
      // A resend is another code, so it counts the same as the first.
      await checkOtpAllowance(phone);
      await retryPhoneOtp();
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setIsSubmitting(false);
    }
  };

  const changeNumber = () => {
    setOtpStep(false);
    setOtpCode('');
    setError('');
  };

  return {
    phone,
    setPhone,
    otpStep,
    otpCode,
    setOtpCode,
    isSubmitting,
    error,
    cooldown,
    sendCode,
    verify,
    confirm,
    resend,
    changeNumber,
  };
}
