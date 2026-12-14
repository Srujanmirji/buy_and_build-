import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import { BadRequestError } from '../../platform/http/app-error.js';

/**
 * An agent's payout bank account: the one full number this API keeps, because
 * agents are paid by bank transfer and the admin making it needs the number.
 *
 * It is encrypted with AES-256-GCM under PAYOUT_ACCOUNT_KEY before it reaches
 * the database, and bound to the agent's code, so a sealed number copied onto
 * another agent's row does not open. Only the last four digits are stored in
 * the clear, for showing. The key never leaves the server.
 *
 * Values carry a version so the key can be rotated: a new key gets "v2:", and
 * rows are re-sealed under it before "v1:" is retired.
 */

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

/**
 * The key, or null when it is not configured. Null is not an error: the rest of
 * the API keeps working, and saving or revealing an account says it is
 * unavailable. A key that is set but wrong is an error, so a typo fails loudly
 * at boot rather than at the first save.
 */
export function readPayoutAccountKey(
  env: Record<string, string | undefined> = process.env,
): Buffer | null {
  const raw = env.PAYOUT_ACCOUNT_KEY?.trim();
  if (!raw) return null;

  const key = Buffer.from(raw, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `PAYOUT_ACCOUNT_KEY must be ${KEY_BYTES} bytes of base64 (openssl rand -base64 32)`,
    );
  }
  return key;
}

export function sealAccountNumber(key: Buffer, agentCode: string, accountNumber: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(agentCode));
  const body = Buffer.concat([cipher.update(accountNumber, 'utf8'), cipher.final()]);
  return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')}`;
}

/** Throws on anything it cannot authenticate: a changed byte, another key, another agent. */
export function openAccountNumber(key: Buffer, agentCode: string, sealed: string): string {
  const [version, encoded] = sealed.split(':');
  if (version !== VERSION || !encoded) throw new Error('Unknown payout account seal version');

  const raw = Buffer.from(encoded, 'base64');
  // A short value could carry a truncated tag, which GCM would otherwise accept.
  if (raw.length <= IV_BYTES + TAG_BYTES) throw new Error('Payout account seal is too short');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(agentCode));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([
    decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]).toString('utf8');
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
