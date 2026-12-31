import { PHOTO_STATUS_TEXT, type PhotoStatus } from '@buybuild/utils/listing-form/post-photos';
import { HOPELESS_CODES, TOO_LARGE_CODES, codeOf, mediaRefusal } from './postErrors.ts';
import { postingFailureMessage } from './postingErrors.ts';

/** What a photo tile shows: where its upload is, why it stopped, and whether Retry can help. */

export interface PhotoFailure {
  message: string;
  isTooLarge: boolean;
  canRetry: boolean;
}

export function uploadFailure(cause: unknown): PhotoFailure {
  const code = codeOf(cause) ?? '';
  return {
    message: mediaRefusal(cause) ?? postingFailureMessage(cause, 'A photo did not upload.'),
    isTooLarge: TOO_LARGE_CODES.has(code),
    canRetry: !HOPELESS_CODES.has(code),
  };
}

/** Whether one that failed is offered a Retry. */
export const canRetryPhoto = ({ failure }: { failure?: PhotoFailure }): boolean => failure?.canRetry ?? true;

/** The shared sentences say "Retry", the website's button; the app's says "Try again". */
export const tryAgainWords = (sentence: string): string =>
  sentence.replace('Retry it', 'Try it again').replace('Retry', 'Try again');

export interface PhotoTileState {
  state: 'waiting' | 'uploading' | 'done' | 'failed' | 'too_large';
  label: string;
  reason: string | null;
  canRetry: boolean;
}

export function photoTile({
  status,
  failure,
  progress,
}: {
  status: PhotoStatus;
  failure?: PhotoFailure;
  progress?: number;
}): PhotoTileState {
  if (status !== 'failed') {
    return { state: status === 'uploaded' ? 'done' : status, label: status === 'uploading' && progress !== undefined ? `Uploading ${progress}%` : PHOTO_STATUS_TEXT[status], reason: null, canRetry: false };
  }
  return {
    state: failure?.isTooLarge ? 'too_large' : 'failed',
    label: failure?.isTooLarge ? 'Too large' : PHOTO_STATUS_TEXT.failed,
    reason: failure?.message ?? null,
    canRetry: canRetryPhoto({ failure }),
  };
}

/**
 * What to ask before a photo or floor plan is removed, or null when nothing is
 * lost for good: one that never went up is still on the phone.
 */
export function removalQuestion({ status, kind }: { status: PhotoStatus; kind: 'photo' | 'floor_plan' }) {
  if (status !== 'uploaded') return null;
  const noun = kind === 'photo' ? 'photo' : 'floor plan';
  return { title: `Remove this ${noun}?`, message: `The ${noun} is deleted for good. This cannot be undone.` };
}
