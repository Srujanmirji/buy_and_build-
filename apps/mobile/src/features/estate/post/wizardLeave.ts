import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { previousStep, type DraftStep } from './draftFlow.ts';

/**
 * How the posting form is left, the same on both phones: Back is one step,
 * and leaving asks first when something typed or picked would be lost.
 */

export type BackAction = { kind: 'wait' } | { kind: 'leave' } | { kind: 'step'; to: DraftStep };

export function backAction(step: DraftStep, isSaving: boolean): BackAction {
  if (isSaving) return { kind: 'wait' };
  const to = previousStep(step);
  return to ? { kind: 'step', to } : { kind: 'leave' };
}

/**
 * Saves nobody asked for, one after another. One the poster did ask for waits
 * for `settled`, or an older answer could land on top of a newer one.
 */
export function createQuietSaves() {
  let last: Promise<void> = Promise.resolve();
  return {
    run(save: () => Promise<void>) {
      // Nothing to say while away: the answers are still on screen, and Save and continue reports a refusal.
      last = last.then(save).catch(() => undefined);
    },
    settled: () => last,
  };
}

export interface LeaveWork {
  /** The answers as the server last had them, or the empty form. */
  saved: OwnerListingDraft;
  draft: OwnerListingDraft;
  /** Photos and floor plans not on the server yet. */
  unsentPhotos: number;
  /** A picked video is held on the phone until the listing is posted. */
  hasVideo: boolean;
  isEditing: boolean;
}

/** The server's ids are not answers, so a draft having just started is no change. */
const answersOf = ({ serverId: _id, serverKey: _key, ...answers }: OwnerListingDraft) => JSON.stringify(answers);

/** What to ask before the form closes, or null to close at once. */
export function leaveWarning({ saved, draft, unsentPhotos, hasVideo, isEditing }: LeaveWork): { title: string; message: string } | null {
  const lost = [
    answersOf(saved) !== answersOf(draft) ? 'What you changed since the last save will be lost.' : '',
    unsentPhotos === 1 ? '1 photo has not uploaded and will be lost.' : '',
    unsentPhotos > 1 ? `${unsentPhotos} photos have not uploaded and will be lost.` : '',
    hasVideo ? 'The video you picked has not been sent and will be lost.' : '',
  ].filter(Boolean);
  if (lost.length === 0) return null;
  const kept = isEditing
    ? 'What is already saved stays on your listing.'
    : draft.serverId
      ? 'What is already saved stays as a draft in My listings.'
      : '';
  return { title: 'Leave without saving?', message: [...lost, kept].filter(Boolean).join(' ') };
}
