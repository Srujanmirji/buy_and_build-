import { zReferralCodeCheck } from '@buybuild/contracts/schemas';
import type { ReferralCodeCheck } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** Whether a referral code can be used, and whose it is. One that cannot is an answer, not an error. */
export function checkReferralCode(code: string): Promise<ReferralCodeCheck> {
  return apiRequest(
    `/v1/referral/codes/${encodeURIComponent(code)}`,
    parsedWith(zReferralCodeCheck),
    { fallbackError: 'Could not check that referral code.' },
  );
}
