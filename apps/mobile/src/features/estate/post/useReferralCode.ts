import { useState } from 'react';
import { normaliseCode } from '@buybuild/utils/formatters';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { useAnnounce } from '@/lib/useAnnounce';
import { checkReferralCode } from './referral.client';
import { asksReferralCode, createReferralChecks, type ReferralAnswer } from './referralCode';

/** What the server says about the code typed on the first step. An answer stands only for the code it was about. */
export function useReferralCode(draft: OwnerListingDraft) {
  const [ask] = useState(() => createReferralChecks(checkReferralCode));
  const [checking, setChecking] = useState('');
  const [last, setLast] = useState<{ code: string; answer: ReferralAnswer | null } | null>(null);
  const code = asksReferralCode(draft) ? normaliseCode(draft.referralCode) : '';
  const answer = code !== '' && last?.code === code ? last.answer : null;
  const referredBy = answer?.kind === 'valid' ? `Referred by ${answer.agentName}` : '';
  const refusal = answer?.kind === 'refused' ? answer.message : '';
  // Drawn as live regions, which only Android speaks.
  useAnnounce(referredBy || refusal);

  return {
    status: code !== '' && checking === code ? 'Checking the code…' : referredBy,
    refusal,
    /** Asks the server; true when it refuses the code. One it could not check is let through, as on the website. */
    isRefused: async (): Promise<boolean> => {
      if (code === '') return false;
      setChecking(code);
      const found = await ask(code);
      setChecking((current) => (current === code ? '' : current));
      setLast({ code, answer: found });
      return found?.kind === 'refused';
    },
  };
}

export type ReferralCode = ReturnType<typeof useReferralCode>;
