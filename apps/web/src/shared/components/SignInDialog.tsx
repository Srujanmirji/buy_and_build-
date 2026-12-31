import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { setSession } from '../stores/session.store';
import { MarketplaceIcon } from './MarketplaceIcon';
import { isMobileNumber, toUserProfile, usePhoneOtp } from '../hooks/use-phone-otp';
import { OtpInput } from './OtpInput';
import { ICON_TIP } from '../lib/icon-tip';

interface SignInDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Worded for what signing in unlocks, e.g. "Sign in to see the owner's number". */
  title: string;
  /** Called once the session is stored, so the caller can finish what was asked. */
  onSignedIn: () => void;
  /** The number already signed in, when the person is only confirming that it is them. */
  confirmingPhone?: string;
  /** False on staff pages: the sign-in ends with the browser, so it never outlasts the one it replaces. */
  isRemembered?: boolean;
}

/**
 * Phone sign-in over the page the visitor is on.
 *
 * Sending someone to /auth to see one number loses the listing they were
 * reading; this keeps them on it and carries on with the action afterwards.
 * A native <dialog>: the browser traps focus, closes on Escape and dims the page.
 */
export function SignInDialog({
  isOpen,
  onClose,
  title,
  onSignedIn,
  confirmingPhone,
  isRemembered = true,
}: SignInDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const otp = usePhoneOtp();
  const { setPhone } = otp;

  useEffect(() => {
    if (confirmingPhone) setPhone(confirmingPhone);
  }, [confirmingPhone, setPhone]);

  // Layout effect, so what opened it is noted and given the keyboard back even
  // when the whole pop-up is taken off the page rather than closed.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element || !isOpen) return;
    const opener = document.activeElement;
    if (!element.open) element.showModal();
    // The browser would focus the close button, the first thing it finds.
    phoneInput.current?.focus();
    return () => {
      element.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [isOpen]);

  const submitCode = async (code: string) => {
    // Remembered, as on the sign-in page by default: a buyer comparing homes
    // should not have to sign in again for the next listing.
    const session = await otp.verify(code, isRemembered);
    if (!session) return;
    setSession(toUserProfile(session), session.user.role, session.user.staffRoles);
    onSignedIn();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="sign-in-dialog-title"
      onClose={(event) => {
        // A close that was opened again since is not one.
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        // A click on the dimmed page, not on the card, closes it.
        if (event.target === event.currentTarget) onClose();
      }}
      className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-card-hover backdrop:bg-on-surface/50"
    >
      <div className="relative p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          data-tip="Close"
          className={`absolute right-3 top-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${ICON_TIP}`}
        >
          <MarketplaceIcon name="close" className="h-5 w-5" />
        </button>

        <h2
          id="sign-in-dialog-title"
          className="pr-10 font-heading text-2xl font-black leading-tight text-on-surface text-balance"
        >
          {title}
        </h2>

        {!otp.otpStep ? (
          <form
            className="mt-2"
            onSubmit={(event) => {
              event.preventDefault();
              void otp.sendCode();
            }}
          >
            <p className="text-sm text-on-surface-variant">
              Enter your phone number. We will text you a 6-digit code.
            </p>

            <div className="mt-6 rounded-xl border-2 border-outline-variant px-4 pb-2.5 pt-2 transition-colors focus-within:border-primary-container focus-within:ring-4 focus-within:ring-primary-container/25">
              <label
                htmlFor="sign-in-dialog-phone"
                className="block text-xs font-bold text-on-surface-variant"
              >
                Phone number
              </label>
              <div className="mt-1 flex items-center">
                <span className="select-none border-r border-outline-variant pr-3 text-base font-bold text-on-surface">
                  +91
                </span>
                <input
                  id="sign-in-dialog-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  ref={phoneInput}
                  value={otp.phone}
                  onChange={(event) => otp.setPhone(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent pl-3 text-lg font-bold tracking-wide text-on-surface outline-none placeholder:font-medium placeholder:text-on-surface-variant/60"
                  placeholder="98450 12345"
                />
              </div>
            </div>

            {otp.error && (
              <p role="alert" className="mt-3 text-sm font-bold text-error">
                {otp.error}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              className="mt-6 w-full"
              disabled={!isMobileNumber(otp.phone)}
              isLoading={otp.isSubmitting}
            >
              Continue
            </Button>

            {!confirmingPhone && (
              <p className="mt-4 text-xs text-on-surface-variant">
                New here? This creates your account. By continuing you agree to our{' '}
                <Link to="/terms" className="font-bold text-primary underline-offset-2 hover:underline">
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="font-bold text-primary underline-offset-2 hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            )}
          </form>
        ) : (
          <div className="mt-2">
            <p className="text-sm text-on-surface-variant">
              Enter the code sent to{' '}
              <strong className="font-bold text-on-surface">+91 {otp.phone}</strong>.{' '}
              <button
                type="button"
                onClick={otp.changeNumber}
                className="inline-flex min-h-[44px] items-center font-bold text-primary underline underline-offset-2"
              >
                Change
              </button>
            </p>

            <div className="mt-4">
              <OtpInput
                value={otp.otpCode}
                onChange={otp.setOtpCode}
                onComplete={(code) => void submitCode(code)}
                disabled={otp.isSubmitting}
                hasError={Boolean(otp.error)}
              />
            </div>

            {otp.error && (
              <p role="alert" className="mt-3 text-sm font-bold text-error">
                {otp.error}
              </p>
            )}

            <Button
              type="button"
              size="lg"
              className="mt-6 w-full"
              disabled={otp.otpCode.length < 6}
              isLoading={otp.isSubmitting}
              onClick={() => void submitCode(otp.otpCode)}
            >
              Verify and continue
            </Button>

            <button
              type="button"
              disabled={otp.isSubmitting || otp.cooldown > 0}
              onClick={() => void otp.resend()}
              className="mx-auto mt-2 flex min-h-[44px] items-center text-xs font-bold text-primary disabled:text-on-surface-variant"
            >
              {otp.cooldown > 0 ? `Resend code in ${otp.cooldown}s` : 'Resend code'}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
