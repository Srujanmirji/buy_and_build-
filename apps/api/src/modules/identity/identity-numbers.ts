import { ServiceUnavailableError } from '../../platform/http/app-error.js';
import { readSealKey, seal, unseal } from '../../platform/crypto/seal.js';

/**
 * PANs, sealed. The privacy policy says full identity numbers are stored
 * encrypted; this is what makes that true for the PAN, the only full identity
 * number kept (Aadhaar is only ever its last four).
 *
 * Sealed under IDENTITY_NUMBER_KEY, a key of its own: a leak of the payout key
 * does not open PANs, nor the other way round. Bound to where the PAN belongs
 * (see the contexts below), so it opens nowhere else. Only the last four are
 * kept in the clear, which is all a reviewer's list or its owner is shown.
 */

type Env = Record<string, string | undefined>;

/**
 * Where a sealed PAN belongs. Part of the seal: a PAN moved elsewhere does not
 * open. Ids are lower-cased, as Postgres returns them, so the same row opens
 * whichever way its id was spelled in the request that sealed it.
 */
export const panContext = {
  agentApplication: (userId: string) => `agent_application:${userId.toLowerCase()}`,
  sellerApplication: (userId: string) => `seller_application:${userId.toLowerCase()}`,
  providerCheck: (providerId: string) => `provider_check:${providerId.toLowerCase()}`,
};

function key(env: Env): Buffer {
  const found = readSealKey(env, 'IDENTITY_NUMBER_KEY');
  if (!found) {
    // Refused, never stored in the clear instead.
    throw new ServiceUnavailableError(
      'IDENTITY_NUMBERS_UNAVAILABLE',
      'We can’t take identity numbers right now. Please try again later.',
    );
  }
  return found;
}

export function sealPan(pan: string, context: string, env: Env = process.env) {
  return { panEnc: seal(key(env), context, pan), panLast4: pan.slice(-4) };
}

export function openPan(sealed: string, context: string, env: Env = process.env): string {
  return unseal(key(env), context, sealed);
}

/** How a PAN is shown: its last four, behind marks no real PAN could start with. */
export function maskPan(last4: string): string {
  return `••••••${last4}`;
}
