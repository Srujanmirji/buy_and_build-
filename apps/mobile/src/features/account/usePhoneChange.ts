import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UserProfile } from '@buybuild/contracts/types';
import {
  CODE_LENGTH,
  codeFrom,
  isNetworkFailure,
  isPlausiblePhone,
  lockedMessage,
  resendSecondsLeft,
  shortCodeMessage,
} from '@/features/auth/signIn';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { getProfile } from './account.client';
import { endsCodeStep, phoneChangeMessage, wasChangedAnyway } from './phoneChange';
import { changePhone, sendPhoneChangeCode } from './phoneChange.client';

/**
 * Change your number: the new number, the code texted to it, done. The number
 * and the code live only here, never in the address, a log or storage.
 */
export function usePhoneChange() {
  const { user, setUser } = useSession();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'phone' | 'code' | 'done'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [refused, setRefused] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const inFlight = useRef(false);
  /** The number a change was asked for when the reply never came. */
  const lostFor = useRef('');
  const latestUser = useRef(user);
  useEffect(() => {
    latestUser.current = user;
  }, [user]);

  const e164 = `+91${phone}`;
  const resendIn = step === 'code' ? resendSecondsLeft(sentAt, now) : 0;
  useEffect(() => {
    if (resendIn === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendIn]);
  useAnnounce(error);

  /** Every cached answer that may show the old number goes; what is on screen is asked again. */
  const apply = (profile: UserProfile) => {
    queryClient.removeQueries({ type: 'inactive' });
    queryClient.setQueryData(['profile', profile.id], profile);
    void queryClient.invalidateQueries();
    const current = latestUser.current;
    if (current && current.id === profile.id) setUser({ ...current, phone: profile.phone });
    setCode('');
    setStep('done');
  };

  const fail = async (cause: unknown) => {
    if (wasChangedAnyway(cause, lostFor.current === e164)) {
      try {
        apply(await getProfile());
        return;
      } catch (again) {
        setError(phoneChangeMessage(again));
        return;
      }
    }
    if (endsCodeStep(cause)) {
      setStep('phone');
      setCode('');
      setRefused('');
    }
    setError(phoneChangeMessage(cause));
  };

  /** One request at a time: autofill and a tap can arrive together. */
  const run = async (work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const sendCode = () => {
    if (!isPlausiblePhone(phone)) {
      setError('Enter a 10-digit mobile number.');
      return;
    }
    void run(async () => {
      try {
        const allowance = await sendPhoneChangeCode(e164);
        if (!allowance.allowed) {
          setError(lockedMessage(allowance.retryAfterSeconds));
          return;
        }
        setCode('');
        setRefused('');
        setSentAt(Date.now());
        setNow(Date.now());
        setStep('code');
      } catch (cause) {
        await fail(cause);
      }
    });
  };

  const confirm = () => {
    if (code.length !== CODE_LENGTH) {
      setError(shortCodeMessage(code, refused));
      return;
    }
    void run(async () => {
      try {
        apply(await changePhone(e164, code));
      } catch (cause) {
        const isLost = isNetworkFailure(cause);
        if (isLost) lostFor.current = e164;
        setCode('');
        // Only a code the server turned down is shown in red.
        setRefused(isLost ? '' : code);
        await fail(cause);
      }
    });
  };

  return {
    step,
    phone,
    e164,
    code,
    refused,
    error,
    isBusy,
    resendIn,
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
    confirm,
    /** Closing waits for an answer on its way: it may be "changed". */
    closeCode: () => {
      if (inFlight.current) return;
      setStep('phone');
      setCode('');
      setRefused('');
      setError('');
    },
  };
}

export type PhoneChange = ReturnType<typeof usePhoneChange>;
