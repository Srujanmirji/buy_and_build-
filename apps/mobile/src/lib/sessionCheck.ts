export type FailedCheck = { kind: 'signed_out' } | { kind: 'unchecked'; reason: string };

/**
 * What a failed session check at launch means. Only a 401 is the server saying
 * the session ended; no signal, a timeout or a restarting server says nothing
 * about it, so the saved sign-in stays and is checked again.
 * Read by shape: node tests cannot load the API client.
 */
export function outcomeOfFailedCheck(cause: unknown): FailedCheck {
  if (cause instanceof Error && (cause as { status?: unknown }).status === 401) return { kind: 'signed_out' };
  return { kind: 'unchecked', reason: cause instanceof Error ? cause.message : 'Could not check your sign-in.' };
}
