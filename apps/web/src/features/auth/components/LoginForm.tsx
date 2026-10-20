import { useEffect, useRef, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import type { SessionResponse } from '@buybuild/contracts/types';
import type { SessionRole } from '../../../shared/stores/session.store';
import { checkOtpAllowance, retryPhoneOtp, sendPhoneOtp, verifyPhoneOtp } from '../otp-auth.api';
import type { UserProfile } from '../../../shared/types/auth';
import { OtpInput } from './OtpInput';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';

interface LoginFormProps {
  /** `isNewUser` decides whether the caller sends them to onboarding. */
  /**
   * `accountRole` is the server's — buyer, agent, admin or driver — and is
   * separate from `user.role`, which is the buyer's own segment. Both used to
   * be called "role" and only the segment survived sign-in, which is why
   * signing in normally never made anybody an admin.
   */
  onLoginSuccess: (user: UserProfile, isNewUser: boolean, accountRole: SessionRole) => void;
  /**
   * Who the page is speaking to. Agents and promoters sign in through the same
   * phone OTP as everybody else — only the words and the way back differ.
   */
  audience?: LoginAudience;
}

export type LoginAudience = 'customer' | 'agent';

const RESEND_COOLDOWN_SECONDS = 30;

/** Shown in sequence while the round trip to MSG91 is in flight. */
const VERIFY_STAGES = ['Checking your code…', 'Confirming with MSG91…', 'Opening your account…'];

type TrustPoint = { icon: MarketplaceIconName; title: string; copy: string };

const COPY: Record<
  LoginAudience,
  {
    eyebrow: string;
    pitch: string;
    heading: string;
    points: TrustPoint[];
    switchPrompt: string;
    switchLabel: string;
    switchTo: string;
  }
> = {
  customer: {
    eyebrow: 'Buy N Build',
    pitch: 'Everything a site needs, in one account.',
    heading: 'Sign in to Buy N Build',
    points: [
      { icon: 'crane', title: 'Materials in 60 minutes', copy: 'Cement, steel and fittings to your site.' },
      { icon: 'home', title: 'Verified property listings', copy: 'Owners and agents we have checked.' },
      { icon: 'tool', title: 'Trusted local trades', copy: 'Rated plumbers, electricians, contractors.' },
    ],
    switchPrompt: 'Agent or promoter?',
    switchLabel: 'Login as agent / promoter →',
    switchTo: '/agent/login',
  },
  agent: {
    eyebrow: 'Agent & promoter portal',
    pitch: 'Post properties. Earn on every approved listing.',
    heading: 'Agent / promoter login',
    points: [
      { icon: 'building', title: 'Post properties', copy: 'Listings go live as soon as you submit.' },
      { icon: 'rupee', title: 'Earn per approved listing', copy: 'Rewards are credited once a listing passes review.' },
      { icon: 'bank', title: 'Withdraw to your bank', copy: 'Track your balance and request payouts.' },
    ],
    switchPrompt: 'Buying, building or hiring?',
    switchLabel: 'Customer login →',
    switchTo: '/auth',
  },
};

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

export function LoginForm({ onLoginSuccess, audience = 'customer' }: LoginFormProps) {
  const copy = COPY[audience];
  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verifyStage, setVerifyStage] = useState(0);
  const [isVerified, setIsVerified] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Held so the success frame can be shown before the caller navigates away.
  const pendingSession = useRef<{
    user: UserProfile;
    isNew: boolean;
    accountRole: SessionRole;
  } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  // Cycles the reassurance copy while the request is in flight. Cleared on
  // unmount so a fast response cannot advance a stage after the fact.
  useEffect(() => {
    if (!isSubmitting || !otpStep) return;
    setVerifyStage(0);
    const id = window.setInterval(
      () => setVerifyStage((s) => Math.min(s + 1, VERIFY_STAGES.length - 1)),
      700,
    );
    return () => window.clearInterval(id);
  }, [isSubmitting, otpStep]);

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
      // Ask before sending. Three codes per number per hour, counted server-side.
      await checkOtpAllowance(cleanPhone);
      await sendPhoneOtp(cleanPhone);
      setPhone(cleanPhone);
      setOtpStep(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitOtp = async (code: string) => {
    if (!/^\d{6}$/.test(code)) {
      setError('Please enter the 6-digit OTP sent to your phone');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      const session = await verifyPhoneOtp(code, rememberMe);
      pendingSession.current = {
        user: toUserProfile(session),
        isNew: session.onboardingRequired,
        accountRole: session.user.role,
      };
      setIsVerified(true);
    } catch (error) {
      setError(getErrorMessage(error));
      setOtpCode('');
      setIsSubmitting(false);
    }
  };

  // Success frame, then hand off. Kept short: this is confirmation, not a show.
  useEffect(() => {
    if (!isVerified) return;
    const id = window.setTimeout(() => {
      const pending = pendingSession.current;
      if (pending) onLoginSuccess(pending.user, pending.isNew, pending.accountRole);
    }, 900);
    return () => window.clearTimeout(id);
  }, [isVerified, onLoginSuccess]);

  const handleResendOtp = async () => {
    if (cooldown > 0) return;
    setError('');
    setIsSubmitting(true);
    try {
      // A resend is another code, so it counts the same as the first.
      await checkOtpAllowance(phone);
      await retryPhoneOtp();
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setError(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-[1.05fr_1fr] rounded-3xl overflow-hidden shadow-card-hover border border-outline-variant bg-surface-container-lowest max-w-4xl mx-auto">
      {/* Brand panel — hidden on small screens, where it would push the actual
          form below the fold. */}
      <aside className="hidden lg:flex flex-col justify-between bg-brand-ink p-10 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-20 w-72 h-72 rounded-full bg-primary-container/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-28 -left-16 w-72 h-72 rounded-full bg-secondary-container/10 blur-3xl"
        />

        <div className="relative animate-fade-up">
          <span className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.15em] text-primary-container">
            <span className="w-6 h-px bg-primary-container" />
            {copy.eyebrow}
          </span>
          <h2 className="font-heading font-black text-3xl text-white mt-5 leading-tight text-balance">
            {copy.pitch}
          </h2>
        </div>

        <ul className="relative space-y-5 mt-10">
          {copy.points.map((point, index) => (
            <li
              key={point.title}
              className="flex gap-3 animate-fade-up"
              style={{ animationDelay: `${120 + index * 90}ms` }}
            >
              <MarketplaceIcon name={point.icon} className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="text-sm font-bold text-white">{point.title}</p>
                <p className="text-xs text-secondary-fixed-dim mt-0.5 leading-relaxed">
                  {point.copy}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <p className="relative text-[11px] text-secondary-fixed-dim/80 mt-10">
          Your number is used to sign you in and reach you about orders. Nothing else.
        </p>
      </aside>

      <div className="p-7 sm:p-10 flex flex-col justify-center min-h-[30rem]">
        {isVerified ? (
          <div className="text-center animate-pop-in" data-testid="otp-verified">
            <div className="relative w-20 h-20 mx-auto">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-primary-container/30 animate-ring-pulse"
              />
              <span className="relative flex items-center justify-center w-20 h-20 rounded-full bg-primary-container text-on-primary-container font-black"><MarketplaceIcon name="check" className="h-8 w-8" /></span>
            </div>
            <h1 className="font-heading font-black text-2xl text-on-surface mt-6">Verified</h1>
            <p className="text-sm text-on-surface-variant mt-2">Taking you through…</p>
          </div>
        ) : (
          <>
            <header className="animate-fade-up">
              <span className="inline-block px-2.5 py-1 rounded-full bg-tertiary-container text-on-tertiary-container text-[10px] font-black uppercase tracking-wider">
                {otpStep ? 'Step 2 of 2' : 'Step 1 of 2'}
              </span>
              <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-4 text-balance">
                {otpStep ? 'Enter your code' : copy.heading}
              </h1>
              <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
                {otpStep ? (
                  <>
                    Sent to{' '}
                    <strong className="text-on-surface font-bold">+91 {phone}</strong>.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStep(false);
                        setOtpCode('');
                        setError('');
                      }}
                      className="font-bold text-primary underline underline-offset-2 hover:text-on-surface cursor-pointer bg-transparent border-none p-0"
                    >
                      Change
                    </button>
                  </>
                ) : (
                  'We will text you a 6-digit code. No password to remember.'
                )}
              </p>
            </header>

            {error && (
              <div
                role="alert"
                className="mt-5 p-3 rounded-xl bg-error-container border border-error/30 text-on-error-container text-xs font-bold flex items-start gap-2 animate-fade-up"
              >
                <MarketplaceIcon name="alert" className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!otpStep ? (
              <form onSubmit={handleSendOtp} className="mt-7 space-y-5">
                <div>
                  <label
                    htmlFor="phoneInput"
                    className="block text-xs font-black text-on-surface mb-2 uppercase tracking-wide"
                  >
                    Mobile number
                  </label>
                  <div className="flex items-stretch rounded-xl border-2 border-outline-variant bg-surface-container-lowest focus-within:border-primary-container focus-within:ring-4 focus-within:ring-primary-container/25 transition-all">
                    <span className="inline-flex items-center px-4 text-sm font-black text-on-surface-variant border-r border-outline-variant select-none">
                      +91
                    </span>
                    <input
                      id="phoneInput"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="98450 12345"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      required
                      maxLength={10}
                      className="flex-1 min-w-0 px-4 py-3.5 bg-transparent text-lg font-bold tracking-wide text-on-surface outline-none placeholder:text-on-surface-variant/50 placeholder:font-medium"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer text-xs text-on-surface-variant font-bold">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-primary-container rounded"
                  />
                  Keep me signed in on this device
                </label>

                {/* MSG91 mounts its captcha challenge here when one is required. */}
                <div id="msg91-captcha" />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isSubmitting}
                  className="w-full"
                >
                  Send verification code
                </Button>

                <p className="text-[11px] text-on-surface-variant text-center leading-relaxed">
                  First time here? Signing in creates your account — we will ask a few quick
                  questions afterwards.
                </p>
              </form>
            ) : (
              <div className="mt-7 space-y-5">
                <OtpInput
                  value={otpCode}
                  onChange={setOtpCode}
                  onComplete={submitOtp}
                  disabled={isSubmitting}
                  hasError={Boolean(error)}
                />

                {isSubmitting ? (
                  <div
                    className="space-y-2.5 animate-fade-up"
                    role="status"
                    aria-live="polite"
                    data-testid="otp-verifying"
                  >
                    <div className="h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                      <div className="h-full w-1/3 rounded-full bg-primary-container animate-sweep" />
                    </div>
                    <p className="text-xs font-bold text-on-surface-variant text-center">
                      {VERIFY_STAGES[verifyStage]}
                    </p>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={() => submitOtp(otpCode)}
                    disabled={otpCode.length < 6}
                    className="w-full"
                  >
                    Verify &amp; continue
                  </Button>
                )}

                <div className="text-center">
                  <button
                    type="button"
                    disabled={isSubmitting || cooldown > 0}
                    onClick={handleResendOtp}
                    className="text-xs font-bold text-primary hover:text-on-surface disabled:text-on-surface-variant/60 disabled:cursor-not-allowed cursor-pointer bg-transparent border-none"
                  >
                    {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-on-surface-variant text-center mt-8 pt-5 border-t border-outline-variant">
              {copy.switchPrompt}{' '}
              <a href={copy.switchTo} className="font-bold text-on-surface hover:underline">
                {copy.switchLabel}
              </a>
              {audience === 'customer' && (
                <>
                  <br />
                  Want to sell materials?{' '}
                  <a href="/seller" className="font-bold text-on-surface hover:underline">
                    Become a seller →
                  </a>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
