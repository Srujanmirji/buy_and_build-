import { useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { Badge } from '@buybuild/ui/Badge';
import type { SessionResponse } from '@buybuild/contracts/types';
import { retryPhoneOtp, sendPhoneOtp, verifyPhoneOtp } from '../otp-auth.client';
import type { UserProfile } from '../types';

interface LoginFormProps {
  /** `isNewUser` decides whether the caller sends them to onboarding. */
  onLoginSuccess: (user: UserProfile, isNewUser: boolean) => void;
}

/**
 * Phone OTP is the only way in.
 *
 * The email/password tab, the Quick Demo persona switcher, and the Google and
 * WhatsApp buttons are all gone. None of them verified anything — every one
 * signed a fixture user straight into the app, which meant three unauthenticated
 * routes past the OTP the whole login exists to enforce.
 */
function toUserProfile(session: SessionResponse): UserProfile {
  return {
    id: session.user.id,
    name: session.user.fullName ?? 'Verified Buyer',
    phone: session.user.phone,
    email: '',
    role: session.user.buyerRole ?? 'home_builder',
    city: '',
    pincode: '',
    deliverySpeed: 'standard',
    interestedCategories: [],
    whatsappNotifications: false,
    isOnboarded: session.user.isOnboarded,
    createdAt: new Date().toISOString(),
  };
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'OTP service could not complete the request. Please try again.';
}

export function LoginForm({ onLoginSuccess }: LoginFormProps) {
  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await sendPhoneOtp(cleanPhone);
      setPhone(cleanPhone);
      setOtpStep(true);
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode)) {
      setError('Please enter the 6-digit OTP sent to your phone');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      const session = await verifyPhoneOtp(otpCode, rememberMe);
      // The server decides who is new — it is the only side that knows whether
      // this phone number already had an account.
      onLoginSuccess(toUserProfile(session), session.onboardingRequired);
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await retryPhoneOtp();
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8 max-w-md mx-auto shadow-xl border border-slate-200 bg-white">
      <div className="text-center space-y-2 mb-6">
        <Badge
          variant="secondary"
          className="bg-amber-100 text-amber-900 font-extrabold text-[10px] uppercase tracking-wider px-3 py-1"
        >
          BUY &amp; BUILD AUTHENTICATION
        </Badge>
        <h1 className="font-heading font-extrabold text-2xl text-slate-900">
          Welcome to Buy &amp; Build
        </h1>
        <p className="text-xs text-slate-600 font-medium leading-relaxed">
          Sign in with your mobile number to access material orders, property contacts, trade
          services, and site deliveries.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-xs font-semibold flex items-center gap-2"
        >
          <span aria-hidden="true">⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {!otpStep ? (
        <form onSubmit={handleSendOtp} className="space-y-4 text-left">
          <div>
            <label htmlFor="phoneInput" className="block text-xs font-bold text-slate-800 mb-1">
              10-Digit Mobile Number *
            </label>
            <div className="flex gap-2">
              <span className="inline-flex items-center px-3 rounded-lg border border-slate-300 bg-slate-100 text-xs font-bold text-slate-700">
                +91
              </span>
              <Input
                id="phoneInput"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="98450 12345"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
                maxLength={10}
                className="flex-1 font-semibold"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-semibold">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded"
            />
            Keep me signed in on this device
          </label>

          {/* MSG91 mounts its captcha challenge here when one is required. */}
          <div id="msg91-captcha" />

          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none shadow-sm"
          >
            Send Verification OTP →
          </Button>

          <p className="text-[11px] text-slate-500 font-medium text-center leading-relaxed pt-1">
            First time here? Signing in creates your account — we will ask a few quick questions
            afterwards.
          </p>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4 text-left">
          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1 text-xs">
            <span className="font-extrabold text-amber-950 block">OTP Sent to +91 {phone}</span>
            <p className="text-amber-900 text-[11px] font-medium">
              Enter the 6-digit verification code sent by MSG91.
            </p>
          </div>

          <Input
            label="6-Digit OTP Code *"
            placeholder="123456"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            className="text-center font-black tracking-widest text-lg"
          />

          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none shadow-sm"
          >
            Verify &amp; Continue →
          </Button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setOtpCode('');
                setOtpStep(false);
                setError('');
              }}
              className="font-bold text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Edit Mobile Number
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleResendOtp}
              className="font-bold text-amber-700 hover:text-amber-900 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Sending…' : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 pt-4 border-t border-slate-100 text-center">
        <p className="text-[11px] text-slate-500 font-medium">
          Want to sell materials or list properties?{' '}
          <a href="/seller" className="font-bold text-slate-800 hover:underline">
            Become a Seller →
          </a>
        </p>
      </div>
    </Card>
  );
}
