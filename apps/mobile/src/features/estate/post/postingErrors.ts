import { refusalFor, type Refusal } from './postErrors.ts';

/**
 * What a failed save, post or upload says to the poster. The server's own
 * sentence is kept; these two codes get words that say what to do next.
 */
export function postingFailureMessage(cause: unknown, fallback: string): string {
  // Read structurally: ApiError pulls in the native session store, which node tests cannot load.
  const code = cause instanceof Error ? (cause as Error & { code?: string }).code : undefined;
  if (code === 'PROFESSIONAL_CANNOT_POST_AS_OWNER') {
    return 'Your account is registered as an agent or builder, so post this as an agent or builder. Go back to the first step and change “I am”. It is checked before it goes live.';
  }
  if (code === 'STORAGE_QUOTA_EXCEEDED') {
    return 'Your account has used all of its storage for photos, video and documents. Remove some from your other listings, then try again.';
  }
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

/** refusalFor, with the sentence postingFailureMessage gives (it overrides the server's words for two codes). */
export function advisedRefusal(cause: unknown, fallback: string): Refusal {
  return { ...refusalFor(cause, fallback), message: postingFailureMessage(cause, fallback) };
}
