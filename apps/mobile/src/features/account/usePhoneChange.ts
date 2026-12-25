import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { UserProfile } from '@buybuild/contracts/types';
import { sendOtp } from '@/features/auth/auth.client';
import {
  CODE_LENGTH,
  codeFrom,
  isPlausiblePhone,
  lockedMessage,
  resendSecondsLeft,
  sentNotice,
  shortCodeMessage,
} from '@/features/auth/signIn';
import { formatPhone } from '@/features/reveals/contactState';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { getProfile } from './account.client';
import {
  isAnswerUnknown,
  isNumberStale,
  isWaitingForCode,
  phoneChangeMessage,
  stepAfterRefusal,
  type CodeStep,
  type SentCodes,
} from './phoneChange';
import { changePhone, confirmCurrentPhone, sendPhoneChangeCode } from './phoneChange.client';
import { useProfile } from './useProfile';

/**
 * Change your number: the new number, a code texted to the current one, a code
 * texted to the new one, done. The numbers and codes live only here, never in
 * the address, a log or storage.
 */
export function usePhoneChange() {
  const { user, setUser } = useSession();
  const queryClient = useQueryClient();
  const profile = useProfile(user?.id ?? null);
  const [step, setStep] = useState<'phone' | CodeStep | 'done'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [refused, setRefused] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'send' | 'confirm' | null>(null);
  const [sent, setSent] = useState<SentCodes>({});
  const [now, setNow] = useState(() => Date.now());
  const inFlight = useRef(false);
  /** Step 1's code was sent and never answered: it may be spent, and the number proved. */
  const maybeProved = useRef(false);
  const latestUser = useRef(user);
  useEffect(() => {
    latestUser.current = user;
  }, [user]);

  const e164 = `+91${phone}`;
  const current = profile.data?.phone ?? user?.phone ?? '';
  const target = step === 'current' ? current : e164;
  const isCodeStep = step === 'current' || step === 'new';
  const resendIn = isCodeStep ? resendSecondsLeft(sent[target]?.at ?? 0, now) : 0;
  useEffect(() => {
    if (resendIn === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendIn]);
  useAnnounce(error);

  const open = (next: 'phone' | CodeStep) => {
    setCode('');
    setRefused('');
    setNow(Date.now());
    setStep(next);
  };

  /** Texts a code, or opens the boxes again when one has only just gone. False when the number is locked. */
  const textCode = async (next: CodeStep, isResend = false) => {
    const to = next === 'current' ? current : e164;
    if (!isResend && isWaitingForCode(sent, to, Date.now())) {
      open(next);
      return true;
    }
    const allowance = await (next === 'current' ? sendOtp(to) : sendPhoneChangeCode(to));
    if (next === 'current') maybeProved.current = false;
    if (!allowance.allowed) {
      setError(lockedMessage(allowance.retryAfterSeconds));
      return false;
    }
    setSent((all) => ({ ...all, [to]: { at: Date.now(), remaining: allowance.remaining } }));
    open(next);
    AccessibilityInfo.announceForAccessibility(sentNotice(formatPhone(to), allowance.remaining));
    return true;
  };

  /** Back to step 1 because the server no longer holds it proved. */
  const reproveCurrent = async (cause: unknown, isSaid: boolean) => {
    if (!(await textCode('current'))) open('phone');
    else if (isSaid) setError(phoneChangeMessage(cause));
  };

  /** The server says whether the current number still has to be proved. */
  const textNewNumber = async (isResend = false) => {
    try {
      await textCode('new', isResend);
    } catch (cause) {
      if (stepAfterRefusal(cause) !== 'current') throw cause;
      // Said only to someone who had already got as far as the new number.
      await reproveCurrent(cause, isResend);
    }
  };

  /** The account as the server has it now: every cached answer that may show the old number goes. */
  const resync = async (known?: UserProfile) => {
    const fresh = known ?? (await getProfile());
    queryClient.removeQueries({ type: 'inactive' });
    queryClient.setQueryData(['profile', fresh.id], fresh);
    void queryClient.invalidateQueries();
    const session = latestUser.current;
    if (session && session.id === fresh.id) setUser({ ...session, phone: fresh.phone });
    if (fresh.phone !== e164) return false;
    setCode('');
    setStep('done');
    return true;
  };

  const fail = async (cause: unknown) => {
    if (isNumberStale(cause, e164, user?.phone ?? '')) {
      try {
        if (await resync()) return;
      } catch {
        // The refusal below still says what happened.
      }
    }
    if (stepAfterRefusal(cause) === 'phone') open('phone');
    setError(phoneChangeMessage(cause));
  };

  /** One request at a time: autofill and a tap can arrive together. */
  const run = async (kind: 'send' | 'confirm', work: () => Promise<unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    setError('');
    try {
      await work();
    } catch (cause) {
      await fail(cause);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const sendCode = () => {
    if (!isPlausiblePhone(phone)) {
      setError('Enter a 10-digit mobile number.');
      return;
    }
    void run('send', () => textNewNumber());
  };

  const resend = () =>
    void run('send', () => (step === 'current' ? textCode('current', true) : textNewNumber(true)));

  /** A code the server turned down is shown in red; one it never answered is not. */
  const turnDown = (cause: unknown) => {
    setCode('');
    setRefused(isAnswerUnknown(cause) ? '' : code);
  };

  const confirmCurrent = async () => {
    try {
      await confirmCurrentPhone(code);
    } catch (cause) {
      turnDown(cause);
      const isLost = isAnswerUnknown(cause);
      if (!isLost && !maybeProved.current) throw cause;
      maybeProved.current = isLost;
      // It, or the try before it, may have been accepted: then the new number's code can go.
      try {
        await textCode('new');
        return;
      } catch {
        throw cause;
      }
    }
    // That code is spent: there is nothing to go back to.
    setSent((all) => ({ ...all, [current]: undefined }));
    try {
      await textCode('new');
    } catch (cause) {
      open('phone');
      throw cause;
    }
    // A lock on the new number is said on the page, where it can be changed.
    setStep((at) => (at === 'current' ? 'phone' : at));
  };

  const confirmNew = async () => {
    try {
      await resync(await changePhone(e164, code));
    } catch (cause) {
      if (stepAfterRefusal(cause) === 'current') {
        await reproveCurrent(cause, true);
        return;
      }
      turnDown(cause);
      if (isAnswerUnknown(cause)) {
        try {
          if (await resync()) return;
        } catch {
          // Still no answer. Account and Your details ask again when next looked at.
          void queryClient.invalidateQueries({ queryKey: ['profile'] });
        }
      }
      throw cause;
    }
  };

  const confirm = () => {
    if (code.length !== CODE_LENGTH) {
      setError(shortCodeMessage(code, refused));
      return;
    }
    void run('confirm', step === 'current' ? confirmCurrent : confirmNew);
  };

  return {
    step,
    phone,
    current,
    target,
    code,
    refused,
    error,
    isSending: busy === 'send',
    isConfirming: busy === 'confirm',
    resendIn,
    remaining: sent[target]?.remaining ?? 0,
    setPhone: (digits: string) => {
      setPhone(digits);
      setError('');
    },
    setCode: (text: string) => {
      if (inFlight.current) return;
      const digits = codeFrom(text);
      setCode(digits);
      if (digits !== '') setRefused('');
    },
    clearRefused: () => {
      setRefused('');
      setError('');
    },
    sendCode,
    resend,
    confirm,
    /** Closing waits for an answer on its way: it may be "changed". */
    closeCode: () => {
      if (inFlight.current) return;
      open('phone');
      setError('');
    },
  };
}

export type PhoneChange = ReturnType<typeof usePhoneChange>;
