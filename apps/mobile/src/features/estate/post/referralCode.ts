import type { Listing, ReferralCodeCheck } from '@buybuild/contracts/types';
import { normaliseCode } from '@buybuild/utils/formatters';
import { isAgentOrBuilder } from '@buybuild/utils/listing-form/post-inputs';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/** An agent's or builder's referral code: optional, and fixed once the draft is on the server. */

export type ReferralAnswer =
  { kind: 'valid'; agentName: string } | { kind: 'refused'; message: string };

const UNKNOWN = 'We do not recognise that referral code.';
const REFUSALS: Record<NonNullable<ReferralCodeCheck['reason']>, string> = {
  unknown_code: UNKNOWN,
  removed: UNKNOWN,
  not_approved: 'That agent is not yet approved to refer.',
  own_code: 'You cannot use your own referral code.',
};

export const asksReferralCode = (draft: Pick<OwnerListingDraft, 'role' | 'serverId'>): boolean =>
  isAgentOrBuilder(draft) && !draft.serverId;

/** Null when the server could not say: a failed check must not read as a bad code. */
async function answerFor(
  code: string,
  check: (code: string) => Promise<ReferralCodeCheck>,
): Promise<ReferralAnswer | null> {
  try {
    const { isUsable, agentName, reason } = await check(code);
    if (isUsable && agentName) return { kind: 'valid', agentName };
    const why = reason ? REFUSALS[reason] : 'We could not use that referral code.';
    return { kind: 'refused', message: `${why} Change it or clear it to go on.` };
  } catch {
    return null;
  }
}

/**
 * Asks about a code once while the answer is on its way, as leaving the field
 * and Next both ask. Only a good answer is kept: an agent may be approved since.
 */
export function createReferralChecks(check: (code: string) => Promise<ReferralCodeCheck>) {
  const asked = new Map<string, Promise<ReferralAnswer | null>>();
  return (typed: string): Promise<ReferralAnswer | null> => {
    const code = normaliseCode(typed);
    if (code === '') return Promise.resolve(null);
    const before = asked.get(code);
    if (before) return before;
    const answer = answerFor(code, check).then((found) => {
      if (found?.kind !== 'valid') asked.delete(code);
      return found;
    });
    asked.set(code, answer);
    return answer;
  };
}

/** A saved draft with the code it was started with, which only the account's own list gives back. */
export function withKeptCode(
  draft: OwnerListingDraft,
  listings: readonly Pick<Listing, 'id' | 'referralCode'>[],
): OwnerListingDraft {
  const kept = listings.find((listing) => listing.id === draft.serverId)?.referralCode;
  return { ...draft, referralCode: kept ?? '' };
}
