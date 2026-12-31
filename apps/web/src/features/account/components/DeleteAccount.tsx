import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { AccountDeletionBlocker } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';

import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { OtpInput } from '../../../shared/components/OtpInput';
import { usePhoneOtp } from '../../../shared/hooks/use-phone-otp';
import { clearSession, clearTabDrafts, useSession } from '../../../shared/stores/session.store';
import { clearCheckoutAttempt } from '../../../shared/stores/checkout-attempt.store';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import { deleteAccount, fetchDeletionCheck } from '../account-deletion.api';
import { DeletionConsequences } from './DeletionConsequences';

/** A destructive action keeps the app's button shape but reads as red. */
const DANGER = 'bg-error text-on-error shadow-none hover:bg-on-error-container focus-visible:ring-error';

type Check =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  | { state: 'blocked'; blockers: AccountDeletionBlocker[] }
  | { state: 'ready' };

/**
 * Account › Delete account. App Store 5.1.1(v) and Google Play both require it.
 *
 * Explain first, then confirm with a code texted to the account's own number.
 * Whether anything blocks deletion is asked before any code is sent, so nobody
 * spends an OTP on a deletion the server would refuse.
 */
export function DeleteAccount() {
  const [isOpen, setIsOpen] = useState(false);
  const isDeleted = useRef(false);
  const section = useRef<HTMLElement>(null);
  const hasAsked = useRef(false);

  // Closing the dialog puts focus back on the button that opened it.
  useEffect(() => {
    if (isOpen) {
      hasAsked.current = true;
      return;
    }
    if (hasAsked.current) {
      section.current?.querySelector<HTMLButtonElement>('[data-delete-account]')?.focus();
    }
  }, [isOpen]);

  // The session goes as this page does, not before: the signed-in guard around
  // it answers a missing session with the sign-in page, and would get there
  // ahead of the page that says the account is deleted.
  useEffect(
    () => () => {
      if (isDeleted.current) clearSession();
    },
    [],
  );

  return (
    <Card>
      <section ref={section} id="delete-account" aria-labelledby="delete-account-heading" className="scroll-mt-24">
        <h2 id="delete-account-heading" className="font-heading text-lg font-black text-on-surface">
          Delete account
        </h2>
        <p className="mt-1 max-w-prose text-sm text-on-surface-variant">
          Permanently erase your personal details and what you wrote in services, take down
          everything you’ve posted, and close your open service work. Orders and invoices are kept
          for tax law, without your name or phone number.
        </p>
        <Button data-delete-account type="button" className={`mt-4 ${DANGER}`} onClick={() => setIsOpen(true)}>
          Delete account…
        </Button>
      </section>
      {isOpen && (
        <DeleteAccountDialog
          onClose={() => setIsOpen(false)}
          onDeleted={() => {
            isDeleted.current = true;
          }}
        />
      )}
    </Card>
  );
}

function DeleteAccountDialog({ onClose, onDeleted }: { onClose: () => void; onDeleted: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useSession();
  const navigate = useNavigate();
  const otp = usePhoneOtp();
  const [check, setCheck] = useState<Check>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { setPhone } = otp;

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  // The code goes to this account's own number, never one typed in.
  const accountPhone = session?.user.phone ?? '';
  useEffect(() => {
    setPhone(accountPhone.replace(/\D/g, '').slice(-10));
  }, [accountPhone, setPhone]);

  useEffect(() => {
    let isCurrent = true;
    setCheck({ state: 'loading' });
    fetchDeletionCheck()
      .then((result) => {
        if (!isCurrent) return;
        setCheck(result.canDelete ? { state: 'ready' } : { state: 'blocked', blockers: result.blockers });
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setCheck({
          state: 'failed',
          message: cause instanceof Error ? cause.message : 'Could not check your account.',
        });
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  const confirm = async (code: string) => {
    const done = await otp.confirm(code, async (proof) => {
      await deleteAccount(proof);
      return true;
    });
    if (!done) return;
    clearCheckoutAttempt();
    clearTabDrafts();
    onDeleted();
    navigate('/delete-account?deleted=1', { replace: true });
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="delete-account-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget && !otp.isSubmitting) onClose();
      }}
      className="w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-card-hover backdrop:bg-on-surface/50"
    >
      <div className="relative p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          disabled={otp.isSubmitting}
          aria-label="Close"
          data-tip="Close"
          className={`absolute right-3 top-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${ICON_TIP}`}
        >
          <MarketplaceIcon name="close" className="h-5 w-5" />
        </button>

        <h2
          id="delete-account-dialog-title"
          className="pr-10 font-heading text-2xl font-black leading-tight text-on-surface text-balance"
        >
          Delete your account?
        </h2>

        {check.state === 'loading' && (
          <p role="status" className="mt-4 text-sm text-on-surface-variant">
            Checking your account…
          </p>
        )}

        {check.state === 'failed' && (
          <div className="mt-4">
            <p role="alert" className="text-sm font-bold text-error">
              {check.message}
            </p>
            <Button type="button" variant="outline" className="mt-4" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </div>
        )}

        {check.state === 'blocked' && (
          <div className="mt-4">
            <p className="text-sm text-on-surface">You can’t delete your account yet:</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-on-surface">
              {check.blockers.map((blocker) => (
                <li key={blocker.kind}>{blocker.message}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-on-surface-variant">
              Need help?{' '}
              <Link to="/support" className="font-bold text-primary underline underline-offset-2">
                Contact support
              </Link>
            </p>
          </div>
        )}

        {check.state === 'ready' && !otp.otpStep && (
          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              void otp.sendCode();
            }}
          >
            <DeletionConsequences />
            {otp.error && (
              <p role="alert" className="mt-4 text-sm font-bold text-error">
                {otp.error}
              </p>
            )}
            <Button type="submit" size="lg" className={`mt-6 w-full ${DANGER}`} isLoading={otp.isSubmitting}>
              Text a code to +91 {otp.phone}
            </Button>
            <Button type="button" variant="ghost" size="lg" className="mt-2 w-full" onClick={onClose}>
              Keep my account
            </Button>
          </form>
        )}

        {check.state === 'ready' && otp.otpStep && (
          <div className="mt-4">
            <p className="text-sm text-on-surface-variant">
              Enter the code sent to <strong className="font-bold text-on-surface">+91 {otp.phone}</strong>{' '}
              to delete your account. This can’t be undone.
            </p>
            <div className="mt-4">
              <OtpInput
                value={otp.otpCode}
                onChange={otp.setOtpCode}
                onComplete={(code) => void confirm(code)}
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
              className={`mt-6 w-full ${DANGER}`}
              disabled={otp.otpCode.length < 6}
              isLoading={otp.isSubmitting}
              onClick={() => void confirm(otp.otpCode)}
            >
              Delete my account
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
