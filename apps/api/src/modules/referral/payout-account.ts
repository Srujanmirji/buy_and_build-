import { BadRequestError } from '../../platform/http/app-error.js';
import { readSealKey, seal, unseal } from '../../platform/crypto/seal.js';

/**
 * An agent's payout bank account: the one full number this API keeps, because
 * agents are paid by bank transfer and the admin making it needs the number.
 *
 * Sealed (platform/crypto/seal.ts) under PAYOUT_ACCOUNT_KEY before it reaches
 * the database, bound to the agent's code, so a sealed number copied onto
 * another agent's row does not open. Only the last four digits are stored in
 * the clear, for showing. The key never leaves the server.
 */

/** PAYOUT_ACCOUNT_KEY, or null when unset; a malformed key throws. */
export function readPayoutAccountKey(
  env: Record<string, string | undefined> = process.env,
): Buffer | null {
  return readSealKey(env, 'PAYOUT_ACCOUNT_KEY');
}

export function sealAccountNumber(key: Buffer, agentCode: string, accountNumber: string): string {
  return seal(key, agentCode, accountNumber);
}

/** Throws on anything it cannot authenticate: a changed byte, another key, another agent. */
export function openAccountNumber(key: Buffer, agentCode: string, sealed: string): string {
  return unseal(key, agentCode, sealed);
}

export interface PayoutAccountInput {
  accountName: string;
  accountNumber: string;
  ifsc: string;
}

// Indian bank account numbers run from 9 to 18 digits.
const ACCOUNT_NUMBER = /^[0-9]{9,18}$/;
// The same rule as the database's CHECK and the seller form.
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/**
 * Tidies what was typed and refuses what a bank would not accept, naming the
 * field. A name with digits in it is refused: the name is stored in the clear,
 * so a number typed into it would be too.
 */
export function parsePayoutAccount(body: Record<string, unknown>): PayoutAccountInput {
  const accountName =
    typeof body.accountName === 'string' ? body.accountName.replace(/\s+/g, ' ').trim() : '';
  if (accountName.length < 2 || accountName.length > 100 || /[0-9]/.test(accountName)) {
    throw new BadRequestError(
      'INVALID_ACCOUNT_NAME',
      'Enter the account holder’s name as the bank has it.',
    );
  }

  const accountNumber =
    typeof body.accountNumber === 'string' ? body.accountNumber.replace(/[\s-]/g, '') : '';
  if (!ACCOUNT_NUMBER.test(accountNumber)) {
    throw new BadRequestError('INVALID_ACCOUNT_NUMBER', 'An account number is 9 to 18 digits.');
  }

  const ifsc = typeof body.ifsc === 'string' ? body.ifsc.trim().toUpperCase() : '';
  if (!IFSC.test(ifsc)) {
    throw new BadRequestError(
      'INVALID_IFSC',
      'That IFSC is not valid. It is 11 characters, like HDFC0001234.',
    );
  }

  return { accountName, accountNumber, ifsc };
}
