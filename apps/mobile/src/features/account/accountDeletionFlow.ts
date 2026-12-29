/**
 * The decisions of Delete account, apart from React: which step shows, what
 * the code box takes, and when a failed delete in fact went through.
 */
import type { AccountDeletionCheck } from '@buybuild/contracts/types';
import { endsSession } from '../../lib/sessionCheck.ts';

export type DeletionStage = 'checking' | 'check_failed' | 'blocked' | 'explain' | 'code';

/**
 * The server's check comes first: nobody is sent a code for a deletion it
 * would refuse. An answer already held outlasts a failed re-check.
 */
export function deletionStage(check: AccountDeletionCheck | undefined, checkError: unknown, hasSentCode: boolean): DeletionStage {
  if (check === undefined) return checkError ? 'check_failed' : 'checking';
  if (!check.canDelete) return 'blocked';
  return hasSentCode ? 'code' : 'explain';
}

export const cleanCode = (text: string): string => text.replace(/\D/g, '').slice(0, 8);

export const isCodeReady = (code: string): boolean => /^\d{4,8}$/.test(code);

/** Why "Delete my account" is off, or nothing once the code can be sent. */
export const confirmWhy = (code: string): string =>
  isCodeReady(code) ? '' : 'Enter the code from the text message to delete your account.';

/**
 * A delete whose reply never arrived may have gone through, and then the next
 * try is refused because the account's sessions went with it. Read by shape:
 * node tests cannot load ApiError.
 */
export function wasDeletedAnyway(cause: unknown, isReplyLost: boolean): boolean {
  const { status, code } = (cause ?? {}) as { status?: unknown; code?: unknown };
  return isReplyLost && endsSession(status, code);
}
