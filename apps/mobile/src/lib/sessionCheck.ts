export type FailedCheck = { kind: 'signed_out' } | { kind: 'unchecked'; reason: string };

/** The codes the API gives with a 401 when it refuses the session itself (identity.service.ts). */
const SESSION_ENDED: readonly unknown[] = ['SESSION_REQUIRED', 'SESSION_INVALID', 'ACCOUNT_DISABLED'];

/**
 * Whether a refusal says the session is over. The status alone does not: a
 * wrong code answers 401 too, and typing one while deleting an account must
 * show its message, not sign the person out.
 */
export function endsSession(status: unknown, code: unknown): boolean {
  return status === 401 && SESSION_ENDED.includes(code);
}

/**
 * What a failed session check at launch means. Only the server refusing the
 * session ends it; no signal, a timeout or a restarting server says nothing
 * about it, so the saved sign-in stays and is checked again.
 * Read by shape: node tests cannot load the API client.
 */
export function outcomeOfFailedCheck(cause: unknown): FailedCheck {
  const { status, code } = (cause ?? {}) as { status?: unknown; code?: unknown };
  if (endsSession(status, code)) return { kind: 'signed_out' };
  return { kind: 'unchecked', reason: cause instanceof Error ? cause.message : 'Could not check your sign-in.' };
}
