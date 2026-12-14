import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { PayoutAccount } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { OtpInput } from '../../../shared/components/OtpInput';
import { usePhoneOtp } from '../../../shared/hooks/use-phone-otp';
import { useSession } from '../../../shared/stores/session.store';
import { fetchMyPayoutAccount, setMyPayoutAccount } from '../../../shared/api/referral.api';
import {
  EMPTY_PAYOUT_ACCOUNT,
  payoutAccountErrors,
  toPayoutAccountRequest,
  type PayoutAccountFields,
} from '../payout-account-form';
import { TextField } from './steps/TextField';

type Load =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; account: PayoutAccount | null };

// In the order the fields appear, so "the first invalid one" is the first seen.
const FIELD_IDS: Record<keyof PayoutAccountFields, string> = {
  accountName: 'payout-account-name',
  ifsc: 'payout-account-ifsc',
  accountNumber: 'payout-account-number',
  confirmNumber: 'payout-account-confirm',
};
const CHANGE_ID = 'payout-account-change';

/**
 * Where an agent's referral payouts go.
 *
 * Shown masked once saved: the full number lives only on the server, sealed.
 * Saving or changing it texts a code to the account's own number first, so a
 * borrowed, unlocked laptop cannot send an agent's money elsewhere. The number
 * typed here is held in memory only and cleared once saved.
 */
export function PayoutAccountCard({ onSaved }: { onSaved: () => void }) {
  const [load, setLoad] = useState<Load>({ phase: 'loading' });
  const [isEditing, setIsEditing] = useState(false);
  // A fresh form, and a fresh code flow, for every attempt.
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  // Back on the masked view after Cancel or a save, focus goes to Change
  // rather than falling to the page.
  const [shouldFocusChange, setShouldFocusChange] = useState(false);
  const isCurrent = useRef(true);

  const loadAccount = useCallback(() => {
    setLoad({ phase: 'loading' });
    fetchMyPayoutAccount()
      .then(({ account }) => {
        if (isCurrent.current) setLoad({ phase: 'ready', account });
      })
      .catch((cause: unknown) => {
        if (!isCurrent.current) return;
        setLoad({
          phase: 'error',
          message: cause instanceof Error ? cause.message : 'Could not load your payout account.',
        });
      });
  }, []);

  useEffect(() => {
    isCurrent.current = true;
    loadAccount();
    return () => {
      isCurrent.current = false;
    };
  }, [loadAccount]);

  useEffect(() => {
    if (!shouldFocusChange) return;
    document.getElementById(CHANGE_ID)?.focus();
    setShouldFocusChange(false);
  }, [shouldFocusChange]);

  if (load.phase === 'loading') {
    return (
      <div
        role="status"
        aria-label="Loading your payout account"
        className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100"
      />
    );
  }
  if (load.phase === 'error') {
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
        <p role="alert" className="text-sm font-bold text-rose-800">
          {load.message}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-[44px] text-xs font-bold"
          onClick={loadAccount}
        >
          Try again
        </Button>
      </div>
    );
  }

  const { account } = load;
  const isFormOpen = isEditing || account === null;

  return (
    <div className="mt-4 rounded-xl border border-slate-200 p-4">
      <h3 className="text-sm font-black text-slate-900">Paid to</h3>

      {account && !isFormOpen && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-800">
            <span className="font-bold">{account.accountName}</span> · account ending{' '}
            <span className="font-bold tabular-nums">{account.accountLast4}</span> · IFSC{' '}
            <span className="font-bold">{account.ifsc}</span>
          </p>
          <Button
            id={CHANGE_ID}
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[44px] text-xs font-bold"
            onClick={() => {
              setSaved(null);
              setAttempt((n) => n + 1);
              setIsEditing(true);
            }}
          >
            Change
          </Button>
        </div>
      )}

      {/* Always present, so a save is announced when its text arrives. */}
      <p role="status" className={saved ? 'mt-2 text-xs font-bold text-emerald-800' : 'sr-only'}>
        {saved ?? ''}
      </p>

      {isFormOpen && (
        <PayoutAccountForm
          key={attempt}
          isChange={account !== null}
          onCancel={() => {
            setIsEditing(false);
            setShouldFocusChange(true);
          }}
          onSaved={(next) => {
            setIsEditing(false);
            setShouldFocusChange(true);
            setLoad({ phase: 'ready', account: next });
            setSaved(`Saved. Payouts now go to the account ending ${next.accountLast4}.`);
            onSaved();
          }}
        />
      )}
    </div>
  );
}

/**
 * Entering the account, then the code. The number typed here lives only in
 * this component's state, which is gone once it unmounts after saving.
 */
function PayoutAccountForm({
  isChange,
  onCancel,
  onSaved,
}: {
  isChange: boolean;
  onCancel: () => void;
  onSaved: (account: PayoutAccount) => void;
}) {
  const [fields, setFields] = useState<PayoutAccountFields>(EMPTY_PAYOUT_ACCOUNT);
  const [hasTried, setHasTried] = useState(false);
  const otp = usePhoneOtp();
  const { setPhone, otpStep } = otp;
  // Opened by Change, or back from the code step: start at the first field.
  // Not on a first visit, where the form is simply part of the page.
  const shouldFocusFirst = useRef(isChange);
  useEffect(() => {
    if (otpStep || !shouldFocusFirst.current) return;
    shouldFocusFirst.current = false;
    document.getElementById(FIELD_IDS.accountName)?.focus();
  }, [otpStep]);

  // The code goes to this account's own number, never one typed in.
  const session = useSession();
  const accountPhone = session?.user.phone ?? '';
  useEffect(() => {
    setPhone(accountPhone.replace(/\D/g, '').slice(-10));
  }, [accountPhone, setPhone]);

  const fieldErrors = hasTried ? payoutAccountErrors(fields) : {};
  const edit = (key: keyof PayoutAccountFields) => (value: string) =>
    setFields((current) => ({ ...current, [key]: value }));

  const sendCode = (event: FormEvent) => {
    event.preventDefault();
    if (otp.isSubmitting) return;
    // Rendered before focus moves, so the field is read out with its error.
    flushSync(() => setHasTried(true));
    const invalid = payoutAccountErrors(fields);
    const first = (Object.keys(FIELD_IDS) as (keyof PayoutAccountFields)[]).find(
      (key) => invalid[key],
    );
    if (first) {
      // Field errors are read out with their field, so take the agent there.
      document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    void otp.sendCode();
  };

  const confirm = async (code: string) => {
    const next = await otp.confirm(code, (accessToken) =>
      setMyPayoutAccount({ ...toPayoutAccountRequest(fields), accessToken }),
    );
    if (next) onSaved(next);
  };

  const cancelButton = isChange && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="min-h-[44px] text-xs font-bold"
      onClick={onCancel}
    >
      Cancel
    </Button>
  );

  if (otp.otpStep) {
    return (
      <div className="mt-2 space-y-3">
        <p className="text-xs text-slate-600 font-medium">
          Enter the code sent to{' '}
          <strong className="font-bold text-slate-900">+91 {otp.phone}</strong> to save the account
          ending{' '}
          <strong className="font-bold text-slate-900">
            {toPayoutAccountRequest(fields).accountNumber.slice(-4)}
          </strong>
          .
        </p>
        <OtpInput
          value={otp.otpCode}
          onChange={otp.setOtpCode}
          onComplete={(code) => void confirm(code)}
          disabled={otp.isSubmitting}
          hasError={Boolean(otp.error)}
        />
        {otp.error && (
          <p role="alert" className="text-xs font-bold text-rose-800">
            {otp.error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={otp.otpCode.length < 6}
            isLoading={otp.isSubmitting}
            className="min-h-[44px] text-xs font-black"
            onClick={() => void confirm(otp.otpCode)}
          >
            Save account
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-[44px] text-xs font-bold"
            onClick={() => {
              shouldFocusFirst.current = true;
              otp.changeNumber();
            }}
          >
            Edit details
          </Button>
          <button
            type="button"
            disabled={otp.isSubmitting || otp.cooldown > 0}
            onClick={() => void otp.resend()}
            className="min-h-[44px] text-xs font-bold text-amber-800 disabled:text-slate-500"
          >
            {otp.cooldown > 0 ? `Resend code in ${otp.cooldown}s` : 'Resend code'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={sendCode} noValidate className="mt-2 space-y-4">
      <p className="text-xs text-slate-600 font-medium">
        {isChange
          ? 'Payouts go to the new account from your next withdrawal. Ones already requested keep the old account.'
          : 'Add the bank account you want referral payouts sent to. We text a code to your number to confirm it.'}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          id={FIELD_IDS.accountName}
          label="Account holder’s name"
          autoComplete="name"
          maxLength={100}
          value={fields.accountName}
          error={fieldErrors.accountName}
          onChange={edit('accountName')}
        />
        <TextField
          id={FIELD_IDS.ifsc}
          label="IFSC"
          hint="On your cheque book or passbook, like HDFC0001234."
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={11}
          value={fields.ifsc}
          error={fieldErrors.ifsc}
          onChange={edit('ifsc')}
        />
        <TextField
          id={FIELD_IDS.accountNumber}
          label="Account number"
          inputMode="numeric"
          autoComplete="off"
          maxLength={24}
          value={fields.accountNumber}
          error={fieldErrors.accountNumber}
          onChange={edit('accountNumber')}
        />
        <TextField
          id={FIELD_IDS.confirmNumber}
          label="Account number again"
          inputMode="numeric"
          autoComplete="off"
          maxLength={24}
          value={fields.confirmNumber}
          error={fieldErrors.confirmNumber}
          onChange={edit('confirmNumber')}
        />
      </div>
      {otp.error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800"
        >
          {otp.error}
        </p>
      )}
      {/* MSG91 mounts its captcha challenge here when one is required. */}
      <div id="msg91-captcha" />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          aria-disabled={otp.isSubmitting || undefined}
          className="min-h-[44px] text-xs font-black aria-disabled:opacity-60"
        >
          {otp.isSubmitting ? 'Sending code…' : `Text a code to +91 ${otp.phone}`}
        </Button>
        {cancelButton}
      </div>
    </form>
  );
}
