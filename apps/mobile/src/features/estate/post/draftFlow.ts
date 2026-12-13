import type { Listing, StartListingDraftRequest, UpdateListingRequest } from '@buybuild/contracts/types';
import { draftKey, startRequest, toDraftPatch } from '@buybuild/utils/listing-form/post-draft';
import { stepErrors, type OwnerListingDraft, type PostStep } from '@buybuild/utils/listing-form/post-property';
import { livingAsks } from '@buybuild/utils/listing-form/post-living';

/**
 * The app's server-draft posting flow (mobile posting M1): which step is
 * showing, what leaving a step sends, and which saved draft to carry on.
 * Pure, so it is tested without a phone. Every form rule is the shared one
 * from @buybuild/utils/listing-form, the same as the website's post page.
 */

/** The steps the app asks so far; photos, amenities and review come in later milestones. */
export const DRAFT_STEPS = ['basics', 'location', 'details', 'pricing'] as const satisfies readonly PostStep[];
export type DraftStep = (typeof DRAFT_STEPS)[number];
/** Where the wizard is: one of its steps, or past the last with the draft saved. */
export type WizardStep = DraftStep | 'done';

/**
 * Whether the app asks this draft its profile and price yet (M2): a home for
 * rent or sale, whole or on sharing basis. Commercial, plot, PG and flatmate
 * listings have their own questions, which come in M3; until then they stop
 * after the location, saved, and are finished on the website.
 */
export function reachesProfile(draft: OwnerListingDraft): boolean {
  return draft.category === 'residential' && !livingAsks(draft).flatmates;
}

/** The steps this draft goes through in the app. */
export function wizardSteps(draft: OwnerListingDraft): readonly DraftStep[] {
  return reachesProfile(draft) ? DRAFT_STEPS : DRAFT_STEPS.slice(0, 2);
}

export type StepErrors = Partial<Record<keyof OwnerListingDraft, string>>;

export function errorsFor(step: DraftStep, draft: OwnerListingDraft): StepErrors {
  return stepErrors(step, draft);
}

/** Next is allowed only once the shared rules find nothing to say about this step. */
export function canLeave(step: DraftStep, draft: OwnerListingDraft): boolean {
  return Object.keys(errorsFor(step, draft)).length === 0;
}

export function nextStep(step: DraftStep, draft: OwnerListingDraft): WizardStep {
  const steps = wizardSteps(draft);
  return steps[steps.indexOf(step) + 1] ?? 'done';
}

/** The step Back goes to, or null on the first. */
export function previousStep(step: DraftStep, draft: OwnerListingDraft): DraftStep | null {
  const steps = wizardSteps(draft);
  return steps[steps.indexOf(step) - 1] ?? null;
}

/** The last step this draft is asked, where "Change my answers" on the end screen goes back to. */
export function lastStep(draft: OwnerListingDraft): DraftStep {
  const steps = wizardSteps(draft);
  return steps[steps.length - 1] ?? 'basics';
}

/** A resumed draft opens at its first unfinished step, or at the end when every step it is asked is done. */
export function resumeStep(draft: OwnerListingDraft): WizardStep {
  return wizardSteps(draft).find((step) => !canLeave(step, draft)) ?? 'done';
}

/**
 * The draft to carry on with, from the account's listings: the newest one
 * still a draft. The server copy is the truth on every device, so nothing is
 * kept on the phone.
 */
export function pickDraft(listings: readonly Pick<Listing, 'id' | 'status' | 'createdAt'>[]): string | null {
  const drafts = listings.filter((listing) => listing.status === 'draft');
  const newest = drafts.reduce<(typeof drafts)[number] | null>(
    (best, listing) => (best === null || listing.createdAt > best.createdAt ? listing : best),
    null,
  );
  return newest?.id ?? null;
}

/**
 * What a save must do first. Purpose and who is posting are fixed when a
 * draft starts, so a change to either replaces the draft (as on the website).
 */
export type SavePlan = { kind: 'start' } | { kind: 'restart'; deleteId: string } | { kind: 'patch'; id: string };

export function savePlan(draft: OwnerListingDraft): SavePlan {
  if (!draft.serverId) return { kind: 'start' };
  if (draft.serverKey !== draftKey(draft)) return { kind: 'restart', deleteId: draft.serverId };
  return { kind: 'patch', id: draft.serverId };
}

/**
 * The edit sent on leaving a step. Title and description are not asked on
 * these steps, so they are left as the server has them: a resumed draft whose
 * old text the server would now refuse must not block every save.
 */
export function draftPatch(draft: OwnerListingDraft): UpdateListingRequest {
  const patch: UpdateListingRequest = { ...toDraftPatch(draft) };
  delete patch.title;
  delete patch.description;
  return patch;
}

export interface DraftApi {
  start: (body: StartListingDraftRequest) => Promise<Pick<Listing, 'id'>>;
  update: (id: string, patch: UpdateListingRequest) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
}

/**
 * Saves what is said so far: starts (or restarts) the server draft when
 * needed, then sends every answer. `onStarted` hears the new id before the
 * edit goes, so a failed edit retried later does not start a second draft.
 */
export async function saveDraft(
  draft: OwnerListingDraft,
  api: DraftApi,
  onStarted: (started: OwnerListingDraft) => void = () => undefined,
): Promise<OwnerListingDraft> {
  const plan = savePlan(draft);
  let saved = draft;
  if (plan.kind !== 'patch') {
    // The old draft is replaced; if it is already gone there is nothing to keep.
    if (plan.kind === 'restart') await api.remove(plan.deleteId).catch(() => undefined);
    const { id } = await api.start(startRequest(draft));
    saved = { ...draft, serverId: id, serverKey: draftKey(draft) };
    onStarted(saved);
  }
  await api.update(saved.serverId, draftPatch(saved));
  return saved;
}

/** A changed pincode forgets the old city, so a stale one cannot pass the location step. */
export function pincodePatch(text: string): Partial<OwnerListingDraft> {
  return { pincode: text.replace(/\D/g, '').slice(0, 6), city: '', state: '' };
}

export const isFullPincode = (pincode: string) => /^[1-9]\d{5}$/.test(pincode);
