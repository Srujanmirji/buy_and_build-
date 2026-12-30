import type {
  Listing,
  StartListingDraftRequest,
  UpdateListingRequest,
} from '@buybuild/contracts/types';
import { draftKey, startRequest, toDraftPatch } from '@buybuild/utils/listing-form/post-draft';
import {
  LISTING_TEXT_FIELDS,
  listingFieldProblem,
  listingTextProblem,
  type ListingTextField,
} from '@buybuild/contracts/contact-details';
import {
  stepErrors,
  type OwnerListingDraft,
  type PostStep,
} from '@buybuild/utils/listing-form/post-property';

/**
 * The app's server-draft posting flow (mobile posting M1): which step is
 * showing, what leaving a step sends, and which saved draft to carry on.
 * Pure, so it is tested without a phone. Every form rule is the shared one
 * from @buybuild/utils/listing-form, the same as the website's post page.
 */

/** Every step the website asks, the review last. */
export const DRAFT_STEPS = [
  'basics',
  'location',
  'details',
  'pricing',
  'photos',
  'amenities',
  'review',
] as const satisfies readonly PostStep[];
export type DraftStep = (typeof DRAFT_STEPS)[number];
/** Where the wizard is: one of its steps, or 'done' once the listing is posted. */
export type WizardStep = DraftStep | 'done';

export type StepErrors = Partial<Record<keyof OwnerListingDraft, string>>;

/** `accountPhone` is the signed-in number: the review's second number may not be the same one. */
export function errorsFor(
  step: DraftStep,
  draft: OwnerListingDraft,
  accountPhone?: string,
): StepErrors {
  return stepErrors(step, draft, accountPhone);
}

/**
 * The problem to name: the highest on the page still to be fixed. `shown` is what the page showed,
 * top down, when Next was refused; the errors' own order is the website's.
 */
export function firstProblem(errors: StepErrors, shown: readonly string[]): string | undefined {
  const left = Object.values(errors);
  return shown.find((words) => left.includes(words)) ?? left[0];
}

/** Next is allowed only once the shared rules find nothing to say about this step. */
export function canLeave(
  step: DraftStep,
  draft: OwnerListingDraft,
  accountPhone?: string,
): boolean {
  return Object.keys(errorsFor(step, draft, accountPhone)).length === 0;
}

/** Every kind goes through every step; each step asks what fits the kind. The review has none after it: it posts. */
export function nextStep(step: DraftStep): DraftStep | null {
  return DRAFT_STEPS[DRAFT_STEPS.indexOf(step) + 1] ?? null;
}

/** The step Back goes to, or null on the first. */
export function previousStep(step: DraftStep): DraftStep | null {
  return DRAFT_STEPS[DRAFT_STEPS.indexOf(step) - 1] ?? null;
}

/** The last step, where "Post listing" is. */
export const LAST_STEP: DraftStep = 'review';

/**
 * A resumed draft opens at its first unfinished step, or at the review when
 * every step is answered: a draft is never posted without being asked.
 */
export function resumeStep(draft: OwnerListingDraft, accountPhone?: string): DraftStep {
  return DRAFT_STEPS.find((step) => !canLeave(step, draft, accountPhone)) ?? LAST_STEP;
}

/** A step named in a link (`?step=photos`), which anybody can type. */
/** What a link says a new listing is; anything else in it is ignored. A PG is not offered this way. */
export function asDraftKind(value: unknown): 'residential' | 'commercial' | 'plot' | undefined {
  return value === 'residential' || value === 'commercial' || value === 'plot' ? value : undefined;
}

export function asDraftStep(value: unknown): DraftStep | undefined {
  return DRAFT_STEPS.find((step) => step === value);
}

/**
 * Where the form opens. A posted listing opens at the step asked for. A draft
 * does too ("Add photos"), but never past a step it has not answered.
 */
export function openingStep(
  draft: OwnerListingDraft,
  {
    wanted,
    isEditing,
    accountPhone,
  }: { wanted?: DraftStep; isEditing: boolean; accountPhone?: string },
): DraftStep {
  if (isEditing) return wanted ?? 'basics';
  const resumeAt = resumeStep(draft, accountPhone);
  return wanted && DRAFT_STEPS.indexOf(wanted) < DRAFT_STEPS.indexOf(resumeAt) ? wanted : resumeAt;
}

/**
 * The draft to carry on with, from the account's listings: the one asked for
 * (a draft opened from My listings) while it is still a draft, otherwise the
 * newest one still a draft. The server copy is the truth on every device, so
 * nothing is kept on the phone.
 */
export function pickDraft(
  listings: readonly Pick<Listing, 'id' | 'status' | 'createdAt'>[],
  wantedId?: string,
): string | null {
  const drafts = listings.filter((listing) => listing.status === 'draft');
  if (wantedId && drafts.some((listing) => listing.id === wantedId)) return wantedId;
  const newest = drafts.reduce<(typeof drafts)[number] | null>(
    (best, listing) => (best === null || listing.createdAt > best.createdAt ? listing : best),
    null,
  );
  return newest?.id ?? null;
}

/** Whether to ask before opening a saved draft: always, unless it is the very one that was tapped. */
export const asksWhichDraft = (saved: OwnerListingDraft | null, wantedId?: string): boolean =>
  saved !== null && saved.serverId !== wantedId;

/**
 * What a save must do first. Purpose and who is posting are fixed when a
 * draft starts, so a change to either replaces the draft (as on the website).
 */
export type SavePlan =
  { kind: 'start' } | { kind: 'restart'; deleteId: string } | { kind: 'patch'; id: string };

export function savePlan(draft: OwnerListingDraft): SavePlan {
  if (!draft.serverId) return { kind: 'start' };
  if (draft.serverKey !== draftKey(draft)) return { kind: 'restart', deleteId: draft.serverId };
  return { kind: 'patch', id: draft.serverId };
}

/**
 * What "Keep it as it was" goes back to: the answers just before the change
 * that would replace the draft. `held` is what was noted before, if anything.
 */
export function beforeRestart(
  held: OwnerListingDraft | null,
  current: OwnerListingDraft,
  next: OwnerListingDraft,
): OwnerListingDraft | null {
  return savePlan(current).kind === 'patch' && savePlan(next).kind === 'restart' ? current : held;
}

/**
 * Whether a step can be saved without being asked anything more: it is
 * finished, and saving it would not replace the draft.
 */
export function canSaveStep(
  step: DraftStep,
  draft: OwnerListingDraft,
  isEditing: boolean,
  accountPhone?: string,
): boolean {
  return canLeave(step, draft, accountPhone) && (isEditing || savePlan(draft).kind === 'patch');
}

/**
 * Whether a draft can be saved unasked as the app goes away. A half-answered
 * step is sent too: the server keeps what it accepts, and a refusal costs nothing.
 */
export function canSaveQuietly(draft: OwnerListingDraft, isEditing: boolean): boolean {
  // Never a posted listing: an unasked save could send a live one back to review.
  return !isEditing && savePlan(draft).kind === 'patch';
}

/** Whether the title and description have been asked by the time this step is left. */
const asksText = (from: DraftStep) => DRAFT_STEPS.indexOf(from) >= DRAFT_STEPS.indexOf('photos');

/**
 * The edit sent on leaving a step. Title and description are asked on the
 * photos step, so before it they are left as the server has them: a resumed
 * draft whose old text the server would now refuse must not block every save.
 * From the photos step on they are sent, as the website does, unless the
 * server would refuse them (the step says why before it can be left).
 */
export function draftPatch(
  draft: OwnerListingDraft,
  from: DraftStep = 'basics',
): UpdateListingRequest {
  const patch: UpdateListingRequest = { ...toDraftPatch(draft) };
  delete patch.title;
  delete patch.description;
  // Other text the server would refuse waits on its step, which says why.
  for (const field of Object.keys(LISTING_TEXT_FIELDS) as ListingTextField[]) {
    if (listingFieldProblem(field, patch[field])) delete patch[field];
  }
  if (!asksText(from)) return patch;
  const title = draft.title.trim();
  if (title.length >= 3 && title.length <= 200 && !listingTextProblem('title', title))
    patch.title = title;
  // Emptied is sent as empty, so an old description can be cleared.
  const description = draft.description.trim();
  if (!listingTextProblem('description', description)) patch.description = description;
  return patch;
}

/**
 * The answers the server holds after `draft` was saved on leaving `from`. The
 * ones `draftPatch` held back are still as they were `before`, so closing the
 * form can say they would be lost.
 */
export function answersHeld(
  before: OwnerListingDraft,
  draft: OwnerListingDraft,
  from: DraftStep,
  accountPhone?: string,
): OwnerListingDraft {
  const refused = DRAFT_STEPS.flatMap(
    (step) => Object.keys(errorsFor(step, draft, accountPhone)) as (keyof OwnerListingDraft)[],
  );
  const unsent = asksText(from) ? refused : [...refused, 'title' as const, 'description' as const];
  return { ...draft, ...Object.fromEntries(unsent.map((field) => [field, before[field]])) };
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
  from: DraftStep = 'basics',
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
  await api.update(saved.serverId, draftPatch(saved, from));
  return saved;
}

/** A changed pincode forgets the old city, so a stale one cannot pass the location step. */
export function pincodePatch(text: string): Partial<OwnerListingDraft> {
  return { pincode: text.replace(/\D/g, '').slice(0, 6), city: '', state: '' };
}

export const isFullPincode = (pincode: string) => /^[1-9]\d{5}$/.test(pincode);
