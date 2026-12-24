import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { DeleteAccountRequest } from '@buybuild/contracts/types';
import { sendOtp } from '@/features/auth/auth.client';
import { resendSecondsLeft } from '@/features/auth/signIn';
import { formatPhone } from '@/features/reveals/contactState';
import { cleanCode, deletionStage, isCodeReady, wasDeletedAnyway } from './accountDeletionFlow';
import { deleteAccount, getDeletionCheck } from './accountDeletion.client';

/**
 * Delete account, for whatever draws it: explain, text a code to the account's
 * own number, delete. Start a fresh one each time the flow is opened.
 *
 * `phone` is the account's number, E.164. `onDeleted` runs once the server has
 * deleted the account, even if the screen has gone by then.
 */
export function useAccountDeletion(phone: string, onDeleted: () => void) {
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const isReplyLost = useRef(false);
  const check = useQuery({ queryKey: ['account-deletion'], queryFn: getDeletionCheck, gcTime: 0 });

  const remove = useMutation({
    mutationFn: async (confirmation: DeleteAccountRequest) => {
      try {
        await deleteAccount(confirmation);
      } catch (cause) {
        if (wasDeletedAnyway(cause, isReplyLost.current)) return;
        const { status } = cause as { status?: number };
        if (status === undefined) isReplyLost.current = true;
        // Something started to block it since the check: show what.
        if (status === 409) void check.refetch();
        throw cause;
      }
    },
    onSuccess: onDeleted,
  });

  const send = useMutation({
    // The last code's refusal says nothing about the next one.
    onMutate: () => remove.reset(),
    mutationFn: async () => {
      const allowance = await sendOtp(phone);
      if (!allowance.allowed) {
        const minutes = Math.max(1, Math.ceil(allowance.retryAfterSeconds / 60));
        throw new Error(`Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
      }
    },
    onSuccess: () => {
      setSentAt(Date.now());
      setNow(Date.now());
    },
  });

  const confirmWith = (confirmation: DeleteAccountRequest) => {
    // A failed resend's message would otherwise stand in front of this answer.
    send.reset();
    remove.mutate(confirmation);
  };

  // Three codes lock the number, for sign-in too, so sending again waits as it does there.
  const resendIn = sentAt === null ? 0 : resendSecondsLeft(sentAt, now);
  useEffect(() => {
    if (resendIn === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  return {
    stage: deletionStage(check.data, check.error, sentAt !== null),
    blockers: check.data?.blockers ?? [],
    checkError: check.error?.message ?? null,
    retryCheck: () => void check.refetch(),
    code,
    setCode: (text: string) => setCode(cleanCode(text)),
    canConfirm: isCodeReady(code),
    notice: sentAt === null ? '' : `Code sent to ${formatPhone(phone)}.`,
    error: send.error?.message ?? remove.error?.message ?? '',
    resendIn,
    isSending: send.isPending,
    isDeleting: remove.isPending,
    /** Nothing may close the flow while this is true: the answer would be missed. */
    isBusy: send.isPending || remove.isPending,
    sendCode: () => send.mutate(),
    confirm: () => confirmWith({ phone, code }),
    /** The server's development bypass, as sign-in has one. Draw it only under `__DEV__`. */
    deleteInDevelopment: () => confirmWith({ accessToken: `dev:${phone}` }),
  };
}
