import { refusalFor, type Refusal } from './postErrors.ts';

/**
 * What a failed save, post or upload says to the poster. The server's own
 * sentence is kept; these two codes get words that say what to do next.
 */
export function postingFailureMessage(cause: unknown, fallback: string): string {
  // Read structurally: ApiError pulls in the native session store, which node tests cannot load.
  const code = cause instanceof Error ? (cause as Error & { code?: string }).code : undefined;
  if (code === 'PROFESSIONAL_CANNOT_POST_AS_OWNER') {
    return 'Your account is registered as an agent or builder, so it cannot post as Owner. Go back to the first step and choose Agent or Builder. We check the listing before it goes live.';
  }
  if (code === 'STORAGE_QUOTA_EXCEEDED') {
    return 'Your account has used all of its storage for photos, video and documents. Remove some from your other listings, then try again.';
  }
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

/** The two codes whose words say what to do next, instead of the server's sentence. */
const ADVISED_CODES = new Set(['PROFESSIONAL_CANNOT_POST_AS_OWNER', 'STORAGE_QUOTA_EXCEEDED']);

/** refusalFor, with advice for the two codes above; every other refusal keeps its own sentence or default. */
export function advisedRefusal(cause: unknown, fallback: string): Refusal {
  const refusal = refusalFor(cause, fallback);
  const code = cause instanceof Error ? (cause as Error & { code?: string }).code : undefined;
  return code && ADVISED_CODES.has(code) ? { ...refusal, message: postingFailureMessage(cause, fallback) } : refusal;
}
