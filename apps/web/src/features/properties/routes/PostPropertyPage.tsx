import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import { readPostAgainNotice } from '../../../shared/lib/post-again';
import { contactDetailsCode } from '@buybuild/contracts/contact-details';
import type { Listing, UpdateListingRequest } from '@buybuild/contracts/types';
import {
  deleteListing,
  fetchMyListings,
  fetchOwnListing,
  publishListingDraft,
  startListingDraft,
  updateListing,
  uploadListingVideo,
  type StreamedMedia,
} from '../../../shared/api/listings.api';
import { PHOTO_HOLDS, photoHold } from '@buybuild/utils/listing-form/post-photos';
import { ApiError } from '../../../shared/api/problem';
import {
  changedFields,
  draftKey,
  fromOwnedListing,
  savePatch,
  startRequest,
  stepPatch,
  withoutRefusedAnswers,
  type SentText,
} from '@buybuild/utils/listing-form/post-draft';
import { ListingDocuments } from '../../../shared/components/ListingDocuments';
import { apiFetch } from '../../../shared/api/api-origin';
import { LeaveGuard } from '../../../shared/components/LeaveGuard';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { accountHere, forgetRefusedUser, getSession, refusedUserId, useSession } from '../../../shared/stores/session.store';
import '../post-property.css';
import { BasicsStep } from '../components/post/BasicsStep';
import { DetailsStep } from '../components/post/DetailsStep';
import { PhotosStep } from '../components/post/PhotosStep';
import { refusalOf } from '../../../shared/lib/file-refusal';
import { canRetryPhoto, useDraftPhotos } from '../use-draft-photos';
import { PricingStep } from '../components/post/PricingStep';
import { AmenitiesStep } from '../components/post/AmenitiesStep';
import { LocationStep } from '../components/post/LocationStep';
import { PostDone, type FailedMedia } from '../components/post/PostDone';
import { PostPreview } from '../components/post/PostPreview';
import { ReviewStep } from '../components/post/ReviewStep';
import { postedHealth } from '@buybuild/utils/listing-form/post-health';
import {
  EMPTY_DRAFT,
  FORM_TEXT_FIELDS,
  postSteps,
  stepErrors,
  type OwnerListingDraft,
  type PostStep,
  propertyScore,
  stepSummary,
} from '@buybuild/utils/listing-form/post-property';
import { rolePatch } from '@buybuild/utils/listing-form/post-basics';
import { clearDraft, loadDraft, loadUnsent, saveDraft, saveUnsent } from '../post-draft-storage';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Post your property for free — Buy N Build',
    description:
      'List your flat, house, shop or plot for rent or sale. Free for owners, agents and builders.',
    url: pageUrl(matches, '/properties/post'),
  });

/** Each step's icon and the line under its title. Presentation only. */
const STEP_LOOK: Record<PostStep, { icon: MarketplaceIconName; lead: string }> = {
  basics: { icon: 'home', lead: 'Who you are, rent or sale, and what kind of property it is.' },
  location: { icon: 'pin', lead: 'Buyers search by area. Your exact address is never shown.' },
  details: { icon: 'sliders', lead: 'The details buyers compare first.' },
  pricing: { icon: 'rupee', lead: 'What it costs, and the terms that come with it.' },
  photos: { icon: 'camera', lead: 'Clear photos and a plain title get far more enquiries.' },
  amenities: { icon: 'star', lead: 'What comes with it, and your rules.' },
  review: { icon: 'check', lead: 'When people can visit, your papers, then one last look before posting.' },
};

const STEP_TITLES: Record<PostStep, string> = {
  basics: 'What are you listing?',
  location: 'Where is it?',
  details: 'Property profile',
  pricing: 'Price and terms',
  photos: 'Photos and a title',
  amenities: 'Amenities and rules',
  review: 'Review and post',
};

/** Where an edit goes back to: only the owner's own lists, whatever the navigation state says. */
const RETURN_PATHS = ['/account/listings', '/agent/listings'];

/** The step names in the edit form, where they differ from posting. */
const EDIT_TITLES: Partial<Record<PostStep, string>> = { review: 'Review and finish' };
const EDIT_LEADS: Partial<Record<PostStep, string>> = {
  review: 'When people can visit, your papers, then one last look. The steps you continued from are already saved.',
};

/** Opening a posted listing in the form: loading it, or why it cannot be opened. */
type EditLoad = { state: 'loading' } | { state: 'ready' } | { state: 'failed'; message: string };

type Submission =
  | { state: 'editing' }
  | { state: 'sending'; message: string }
  | { state: 'failed'; message: string }
  | { state: 'done'; listing: Listing; failedMedia: FailedMedia[]; isRetrying: boolean };

/** A video that did not go up with the listing, kept to try again. */
/**
 * The browser may still hold the listing as it read before an edit (the public
 * read, and the page's own data): both are read afresh so the next visit, or a
 * comparison, has the new price.
 */
function refreshBrowserCopies(listingCode: string): void {
  for (const path of [`/v1/listings/public/${listingCode}`, `/properties/${listingCode}.data`]) {
    void apiFetch(path, { cache: 'reload' }).catch((): null => null);
  }
}

/** Fields the server refuses by code, and the step each is on; its message goes on the field. */
type RefusedField = (typeof FORM_TEXT_FIELDS)[number]['key'] | 'videoUrl' | 'price' | 'visitFrom' | 'secondaryPhone' | 'shownBy';
const FIELD_FOR_CODE: Partial<Record<string, { field: RefusedField; step: PostStep }>> = {
  // TITLE_HAS_CONTACT_DETAILS, LANDMARK_HAS_CONTACT_DETAILS...: each public text field on its own step.
  ...Object.fromEntries(FORM_TEXT_FIELDS.map(({ key, field, step }) => [contactDetailsCode(field), { field: key, step }])),
  VIDEO_URL_INVALID: { field: 'videoUrl', step: 'photos' },
  // A PG's rents are stopped on the details step, before they can be sent.
  RENT_TOO_HIGH: { field: 'price', step: 'pricing' },
  SALE_PRICE_TOO_HIGH: { field: 'price', step: 'pricing' },
  LOCALITY_PUBLIC_HAS_EMOJI: { field: 'locality', step: 'location' },
  INVALID_VISIT_TIMES: { field: 'visitFrom', step: 'review' },
  SECONDARY_PHONE_IS_YOURS: { field: 'secondaryPhone', step: 'review' },
  // A second number that is not an Indian mobile: the only phone a listing save takes.
  PHONE_NOT_SUPPORTED: { field: 'secondaryPhone', step: 'review' },
};

/**
 * An owner posting their own property — the page every "Post Property"
 * button leads to.
 *
 * It used to lead to the materials-seller application, which never reached a
 * listing form at all. Seven short steps instead: what, where, the details that
 * kind of property has, price and terms, photos and a title, amenities and rules, then a review with visits and papers. Signing in happens over
 * the page after the first step, so the first thing asked is the property,
 * not the person.
 */
const focusFirstError = () =>
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>(
        '[aria-invalid="true"] input, input[aria-invalid="true"], textarea[aria-invalid="true"]',
      )
      ?.focus(),
  );

/** Answers that mean nothing apart: a number without its unit, a kind of property without its group. */
const AREA_PARTS = ['areaUnit', 'bighaSqft'];
const KEPT_WITH: Partial<Record<string, readonly string[]>> = {
  propertyType: ['category'],
  area: AREA_PARTS,
  superBuiltUpArea: AREA_PARTS,
  carpetArea: AREA_PARTS,
};

interface PostPropertyPageProps {
  editListingId?: string;
}

/**
 * The form, begun again when its owner signs out or someone else signs in on the
 * open page: an address and a second number are its owner's. An expired session
 * keeps it, for the same person to sign in again and carry on.
 */
export function PostPropertyPage({ editListingId }: PostPropertyPageProps = {}) {
  const userId = useSession()?.user.id;
  const location = useLocation();
  const [holder, setHolder] = useState({ userId, isSignedIn: userId !== undefined, turn: 0, leftKey: '' });
  if (userId !== (holder.isSignedIn ? holder.userId : undefined)) {
    const isSameForm = holder.userId === undefined || (userId ?? refusedUserId()) === holder.userId;
    setHolder({
      userId: isSameForm ? (userId ?? holder.userId) : userId,
      isSignedIn: userId !== undefined,
      turn: isSameForm ? holder.turn : holder.turn + 1,
      leftKey: isSameForm ? holder.leftKey : location.key,
    });
  }
  // The address and its state name the last person's draft, step and refusal.
  if (holder.leftKey === location.key) return <Navigate to={location.pathname} replace state={null} />;
  return (
    <PostPropertyForm
      key={holder.turn}
      editListingId={editListingId}
      holderId={holder.userId}
      onOwnerBack={() => setHolder((current) => ({ ...current, turn: current.turn + 1 }))}
    />
  );
}

interface PostPropertyFormProps extends PostPropertyPageProps {
  holderId: string | undefined;
  /** The owner of the kept draft signed in before anything was typed: the form begins again with it. */
  onOwnerBack: () => void;
}

function PostPropertyForm({ editListingId, holderId, onOwnerBack }: PostPropertyFormProps) {
  const isEditing = editListingId !== undefined;
  const navigate = useNavigate();
  const location = useLocation();
  // Kept from the first render: a step change navigates without the router's state.
  const [postAgain] = useState(() => readPostAgainNotice(location.state));
  const session = useSession();
  const [params, setParams] = useSearchParams();
  // Read once: a step change navigates without state, and the way back must survive it.
  const [returnPath] = useState(() => RETURN_PATHS.find((path) => path === (location.state as { returnTo?: unknown } | null)?.returnTo));
  const [draft, setDraft] = useState<OwnerListingDraft>(EMPTY_DRAFT);
  const [isRestored, setIsRestored] = useState(false);
  const [editLoad, setEditLoad] = useState<EditLoad>(isEditing ? { state: 'loading' } : { state: 'ready' });
  /** What the server holds for each field, as of the last load or save: an edit sends only what differs. */
  const baseline = useRef<UpdateListingRequest>({});
  const [canSave, setCanSave] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [video, setVideo] = useState<File | null>(null);
  const [voiceOver, setVoiceOver] = useState<File | null>(null);
  /** The server's refusal of a field, shown on it until the field is changed. */
  const [serverErrors, setServerErrors] = useState<Partial<Record<RefusedField, string>>>({});
  /**
   * The title and description the server draft holds, as last sent or loaded.
   * Left out of a save while unchanged, so a draft saved before contact
   * details were refused does not block every step; publishing still checks.
   */
  const sentText = useRef<SentText>({});
  /** An agent's or builder's edit that changed something material sends the listing back for a check. */
  const isAwaitingCheck = useRef(false);
  const [photoProblem, setPhotoProblem] = useState('');
  // Photos go to the server draft as they are picked, so a reload keeps them.
  const draftPhotos = useDraftPhotos(draft.serverId, setPhotoProblem);
  const loadPhotos = draftPhotos.load;
  const [submission, setSubmission] = useState<Submission>({ state: 'editing' });
  /** A draft saved to this account on another visit or device, offered before starting again. */
  const [elsewhere, setElsewhere] = useState<Listing | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const isFocusingRefused = useRef(false);
  const refusedStep = useRef<PostStep>('photos');
  const requestedDraft = params.get('draft');

  const requested = params.get('step');
  // Every count and move below uses this list.
  const steps = postSteps(draft);
  const step: PostStep = steps.includes(requested as PostStep)
    ? (requested as PostStep)
    : 'basics';
  const stepIndex = steps.indexOf(step);
  const accountPhone = session?.user.phone;
  const [isReferralRejected, setIsReferralRejected] = useState(false);
  const referralRefusal = step === 'basics' && isReferralRejected && !draft.serverId ? 'Change or clear the referral code to continue.' : undefined;
  const errors = {
    ...serverErrors,
    ...(showErrors ? stepErrors(step, draft, accountPhone) : {}),
    ...(referralRefusal ? { referralCode: referralRefusal } : {}),
  };

  /** Counts changed answers, so a save only clears the mark if nothing was typed while it ran. */
  const changes = useRef(0);
  /** Editing a posted listing: the count at its last save. */
  const savedChanges = useRef(0);
  /** The answers changed here since the account last had them, by name: these win over its copy, no others. */
  const unsent = useRef<ReadonlySet<string>>(new Set());
  const setUnsent = (names: Iterable<string>) => {
    unsent.current = new Set(names);
    saveUnsent(unsent.current);
  };
  const update = useCallback((patch: Partial<OwnerListingDraft>) => {
    setDraft((current) => {
      // A step can write back what is already there (the pincode's city): that is not a change.
      const isChange = Object.entries(patch).some(([key, value]) => current[key as keyof OwnerListingDraft] !== value);
      if (isChange) {
        changes.current += 1;
        // All of the patch: a new property type also empties the answers that went with the old one.
        if (!isEditing) {
          setUnsent([...unsent.current, ...Object.keys(patch).flatMap((key) => [key, ...(KEPT_WITH[key] ?? [])])]);
        }
      }
      return { ...current, ...patch };
    });
    setServerErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([field]) => !(field in patch))),
    );
  }, [isEditing]);

  /**
   * The kept draft waits for someone else, whose session was refused: it is not
   * shown here, and not written over until this visitor types.
   */
  const isAnothersDraft = useRef(false);

  // Restored after the page has rendered: the server has no saved draft, and
  // reading one during the first render would make the two disagree.
  // The agent portal opens the form with ?role=agent or builder. It never changes the
  // role of a draft the server already holds: that would start another and delete this one.
  const roleParam = params.get('role');
  const presetRole = roleParam === 'agent' || roleParam === 'builder' ? roleParam : undefined;
  useEffect(() => {
    // A posted listing is the server's: nothing is restored from, or kept in, this browser.
    if (!isEditing) {
      const owner = refusedUserId();
      isAnothersDraft.current = owner !== null && owner !== getSession()?.user.id;
      const restored = isAnothersDraft.current ? EMPTY_DRAFT : loadDraft();
      unsent.current = new Set(isAnothersDraft.current ? [] : loadUnsent());
      setDraft(presetRole && !restored.serverId ? { ...restored, ...rolePatch(presetRole) } : restored);
    }
    setIsRestored(true);
    // presetRole is read once, on arrival: later changes to the URL must not overwrite typing.
  }, [isEditing]);

  useEffect(() => {
    if (!isRestored || isEditing || submission.state === 'done') return;
    if (isAnothersDraft.current) {
      if (changes.current === 0) return;
      forgetRefusedUser();
      isAnothersDraft.current = false;
    }
    setCanSave(saveDraft(draft));
  }, [draft, isEditing, isRestored, submission.state]);

  // Signed in, the server copy is the truth, except for answers typed here since
  // the last save: a draft named in the link, else the one this browser was
  // saving to. With neither, a draft saved elsewhere is offered.
  const sessionId = session?.user.id;
  useEffect(() => {
    if (sessionId && isAnothersDraft.current && changes.current === 0) onOwnerBack();
    // Only a sign-in brings the owner back.
  }, [sessionId]);
  const latest = useRef(draft);
  latest.current = draft;
  /** The form as it was when another draft was asked for by its link. */
  const beforeLink = useRef(draft);
  /** A saved draft that could not be read; `isGone` when the server says there is none. */
  const [openFailure, setOpenFailure] = useState<{ id: string; isGone: boolean } | null>(null);
  const resume = useCallback((id: string, isCurrent: () => boolean) => {
    return fetchOwnListing(id)
      .then((owned) => {
        if (!isCurrent()) return;
        setOpenFailure(null);
        if (owned.status === 'draft') {
          sentText.current = { title: owned.listing.title, description: owned.listing.description ?? '' };
          const saved = fromOwnedListing(owned);
          const mine = latest.current;
          // Of another draft, only what was typed while this one loaded belongs to it.
          const typed = Object.keys(mine).filter((key) =>
            mine.serverId === id
              ? unsent.current.has(key)
              : mine[key as keyof OwnerListingDraft] !== beforeLink.current[key as keyof OwnerListingDraft],
          );
          setUnsent(typed);
          setDraft({
            ...saved,
            ...Object.fromEntries(typed.map((key) => [key, mine[key as keyof OwnerListingDraft]])),
            serverId: saved.serverId,
            serverKey: saved.serverKey,
          });
          void loadPhotos(id);
        }
        // Posted already, here or elsewhere: this browser stops saving to it.
        else setDraft((current) => ({ ...current, serverId: '', serverKey: '' }));
      })
      .catch((cause: unknown) => {
        if (!isCurrent()) return;
        // Only "there is no such draft" forgets it. Offline or a server fault keeps it, to try again.
        const isGone = cause instanceof ApiError && cause.status === 404;
        if (isGone) {
          setDraft((current) => (current.serverId === id ? { ...current, serverId: '', serverKey: '' } : current));
        }
        setOpenFailure({ id, isGone });
      });
  }, [loadPhotos]);
  /**
   * The account's copy is on its way. Continue waits, or this browser's older copy would replace it.
   * A later read, "Start a new one", signing out and leaving the page all overtake it.
   */
  const attempt = useRef(0);
  const [isOpening, setIsOpening] = useState(false);
  const stopOpening = useCallback(() => {
    attempt.current += 1;
    setIsOpening(false);
  }, []);
  const open = useCallback((id: string) => {
    const mine = ++attempt.current;
    const isLatest = () => attempt.current === mine;
    setIsOpening(true);
    void resume(id, isLatest).finally(() => {
      if (isLatest()) setIsOpening(false);
    });
  }, [resume]);
  useEffect(() => stopOpening, [sessionId, stopOpening]);
  // Continue waits, or it would start a second draft beside the one not yet read. Not once
  // signed out: Continue is then the way back to sign-in, which reads the draft again.
  const isUnopened = sessionId !== undefined && openFailure !== null && !openFailure.isGone;

  // Once per sign-in: this browser's own draft, or an offer of one saved elsewhere.
  useEffect(() => {
    if (!sessionId || !isRestored || requestedDraft || isEditing) return;
    if (latest.current.serverId) {
      open(latest.current.serverId);
      return;
    }
    let isCurrent = true;
    fetchMyListings()
      .then((mine) => {
        if (isCurrent) setElsewhere(mine.find((listing) => listing.status === 'draft') ?? null);
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
    // requestedDraft is left out on purpose: it is handled below, and re-running
    // this whenever a step changes the URL would reload over unsaved typing.
  }, [sessionId, isRestored, isEditing, open]);

  // A draft opened by its link, from "Continue it" or from the account's listings.
  useEffect(() => {
    if (!sessionId || !isRestored || !requestedDraft || isEditing) return;
    beforeLink.current = latest.current;
    open(requestedDraft);
  }, [sessionId, isRestored, isEditing, requestedDraft, open]);

  // A posted listing opened for editing: the owner's own read of it fills the form.
  useEffect(() => {
    if (editListingId === undefined || !sessionId || !isRestored) return;
    let isCurrent = true;
    fetchOwnListing(editListingId)
      .then((owned) => {
        if (!isCurrent) return;
        // A draft is finished in the post form, not edited.
        if (owned.status === 'draft') {
          navigate(`/properties/post?draft=${encodeURIComponent(owned.listing.id)}`, { replace: true, state: location.state });
          return;
        }
        const loaded = fromOwnedListing(owned);
        sentText.current = { title: owned.listing.title, description: owned.listing.description ?? '' };
        baseline.current = stepPatch(loaded, sentText.current);
        // The confirmation was given when it was posted; it is not asked again to fix a price.
        setDraft({ ...loaded, isOwner: true });
        void loadPhotos(editListingId);
        setEditLoad({ state: 'ready' });
      })
      .catch((cause: unknown) => {
        if (isCurrent) {
          setEditLoad({
            state: 'failed',
            message: cause instanceof Error ? cause.message : 'Could not open this listing.',
          });
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [editListingId, sessionId, isRestored, loadPhotos, navigate]);

  // A step reached by URL with an earlier one unfinished goes back to that one.
  // Not on being signed out: right after a server render the session reads
  // as empty for a moment, and that is not a reason to throw away a step.
  useEffect(() => {
    if (!isRestored || editLoad.state !== 'ready') return;
    const unfinished = steps.slice(0, stepIndex).find(
      (earlier) => Object.keys(stepErrors(earlier, draft, accountPhone)).length > 0,
    );
    if (unfinished) setParams({ step: unfinished }, { replace: true });
  }, [accountPhone, draft, editLoad.state, isRestored, setParams, stepIndex, steps]);

  const goTo = (next: PostStep) => {
    setShowErrors(false);
    setParams(next === 'basics' ? {} : { step: next });
    // The new step's heading, so a screen reader starts at the top of it.
    requestAnimationFrame(() => heading.current?.focus());
  };

  /** A failed save or post: the page says why, and a refused field gets the message too. */
  const refused = (cause: unknown, fallback: string) => {
    setSubmission({ state: 'failed', message: cause instanceof Error ? cause.message : fallback });
    const refusal = cause instanceof ApiError && cause.code ? FIELD_FOR_CODE[cause.code] : undefined;
    if (!refusal) return;
    setServerErrors({ [refusal.field]: cause instanceof Error ? cause.message : fallback });
    // Not goTo: that focuses the step heading, and here the refused field should have focus.
    refusedStep.current = refusal.step;
    if (step !== refusal.step) setParams({ step: refusal.step });
    setShowErrors(true);
    isFocusingRefused.current = true;
  };

  // Once the refused field's step shows it, focus it.
  useEffect(() => {
    if (!isFocusingRefused.current || step !== refusedStep.current) return;
    isFocusingRefused.current = false;
    focusFirstError();
  }, [serverErrors, step]);

  /**
   * Someone else signed in while a request ran, in this tab or another: nothing
   * more is sent, or written in this browser, for the person who started it.
   */
  const hasChangedHands = (sender: string | null) => {
    if (accountHere() === sender) return false;
    setSubmission({ state: 'editing' });
    return true;
  };

  /**
   * Saves what is said so far to the server draft, starting one first if
   * needed. Purpose and who is posting cannot change on a draft, so a change
   * to either starts a new one in place of the old. Returns the draft's id, or
   * null with the reason shown.
   */
  const saveToServer = async (): Promise<string | null> => {
    setSubmission({ state: 'sending', message: 'Saving…' });
    const changesSent = changes.current;
    const sender = accountHere();
    try {
      let id = draft.serverId;
      if (isEditing) {
        // Who posted it and rent or sale cannot change once posted; nothing here may start another listing.
        if (!id || draft.serverKey !== draftKey(draft)) {
          throw new Error('Who is posting and rent or sale cannot change on a posted listing.');
        }
        // Compared with refused text still in, so text left alone is not taken for text rubbed out.
        const changed = withoutRefusedAnswers(changedFields(baseline.current, stepPatch(draft, sentText.current)));
        if (Object.keys(changed).length > 0) {
          const updated = await updateListing(id, changed);
          if (hasChangedHands(sender)) return null;
          isAwaitingCheck.current = updated.status === 'pending_review';
          if (updated.listingCode) refreshBrowserCopies(updated.listingCode);
        }
        baseline.current = { ...baseline.current, ...changed };
        savedChanges.current = changesSent;
        sentText.current = {
          title: changed.title ?? sentText.current.title,
          description: changed.description ?? sentText.current.description,
        };
        setSubmission({ state: 'editing' });
        return id;
      }
      if (!id || draft.serverKey !== draftKey(draft)) {
        const isRestart = id !== '';
        if (id) await deleteListing(id).catch(() => undefined);
        if (hasChangedHands(sender)) return null;
        id = (await startListingDraft(startRequest(draft))).id;
        if (hasChangedHands(sender)) return null;
        if (isRestart) {
          // Photos picked here go up again to the new draft; ones only on the old draft went with it.
          const lost = draftPhotos.restart();
          if (lost > 0) {
            setPhotoProblem(
              `${lost === 1 ? 'One photo' : `${lost} photos`} from your saved listing could not be kept when it changed. Add ${lost === 1 ? 'it' : 'them'} again.`,
            );
          }
        }
        sentText.current = {};
        // The new draft holds almost nothing until the save below: if that fails, all of these answers still win.
        setUnsent(Object.keys(draft).filter((key) => key !== 'serverId' && key !== 'serverKey'));
        const serverKey = draftKey(draft);
        setDraft((current) => ({ ...current, serverId: id, serverKey }));
      }
      const sent = sentText.current;
      const patch = savePatch(draft, sent);
      await updateListing(id, patch);
      if (hasChangedHands(sender)) return null;
      sentText.current = { title: patch.title ?? sent.title, description: patch.description ?? sent.description };
      // What was typed while this ran is not on the account yet.
      setUnsent([...unsent.current].filter((key) => latest.current[key as keyof OwnerListingDraft] !== draft[key as keyof OwnerListingDraft]));
      setSubmission({ state: 'editing' });
      return id;
    } catch (cause) {
      if (hasChangedHands(sender)) return null;
      refused(cause, 'Could not save your answers. Try again.');
      return null;
    }
  };


  // A hold message follows its photos (after a Retry or a Remove) and goes once they are up, so it never contradicts them.
  const heldNow = photoHold([...draftPhotos.photos, ...draftPhotos.floorPlans], canRetryPhoto);
  useEffect(() => {
    if (submission.state !== 'failed' || submission.message === heldNow || !PHOTO_HOLDS.includes(submission.message)) return;
    setSubmission(heldNow ? { state: 'failed', message: heldNow } : { state: 'editing' });
  }, [heldNow, submission]);

  const advance = async () => {
    const sender = accountHere();
    const id = await saveToServer();
    if (id === null) return;
    if (step === 'photos' || step === 'review') {
      // Anything picked before there was a draft goes up now.
      await draftPhotos.drain(id);
      if (hasChangedHands(sender)) return;
      const hold = photoHold(draftPhotos.current(), canRetryPhoto);
      if (hold) {
        setSubmission({ state: 'failed', message: hold });
        return;
      }
    }
    if (step === 'review') await (isEditing ? finishEditing() : publish(id));
    else goTo(steps[stepIndex + 1]!);
  };

  const next = () => {
    if (referralRefusal || Object.keys(stepErrors(step, draft, accountPhone)).length > 0) {
      setShowErrors(true);
      focusFirstError();
      return;
    }
    const hold = step === 'photos' || step === 'review' ? photoHold(draftPhotos.current(), canRetryPhoto) : '';
    // Waiting with no draft yet is fine: advancing starts the draft and sends them.
    if (hold && (draftPhotos.isUploading || draftPhotos.failedCount > 0)) {
      setSubmission({ state: 'failed', message: hold });
      return;
    }
    // Asked after the first step, and again wherever someone arrives signed out.
    if (!session) {
      setIsSigningIn(true);
      return;
    }
    void advance();
  };

  const [mediaUpload, setMediaUpload] = useState<{ media: StreamedMedia; fraction: number } | null>(null);
  const sendingMedia = useRef<AbortController | null>(null);
  /**
   * Cancel stops the file on its way and the ones after it; all are offered
   * again. One already refused for good is not sent: it only keeps its reason.
   */
  const uploadMedia = async (listing: Listing, queue: readonly FailedMedia[]) => {
    const controller = new AbortController();
    sendingMedia.current = controller;
    const failed: FailedMedia[] = [];
    const sender = accountHere();
    for (const item of queue) {
      if (hasChangedHands(sender)) break;
      if (item.refusal) {
        failed.push(item);
        continue;
      }
      const show = (fraction: number) => {
        if (accountHere() !== sender) controller.abort();
        setMediaUpload({ media: item.media, fraction });
      };
      setSubmission((current) =>
        current.state === 'sending' ? { state: 'sending', message: `Uploading the ${item.media}…` } : current,
      );
      show(0);
      await uploadListingVideo(listing.id, item.file, show, item.media, controller.signal).catch((cause: unknown) =>
        failed.push({ ...item, refusal: refusalOf(cause) }),
      );
    }
    setMediaUpload(null);
    return failed;
  };

  /** Everything is saved already, step by step: back to the list with the news. */
  const finishEditing = async () => {
    const notice = isAwaitingCheck.current
      ? 'Your changes are saved. Our team checks them before your listing shows again.'
      : 'Your changes are saved.';
    await navigate(returnPath ?? RETURN_PATHS[0]!, { state: { notice } });
  };

  const publish = async (id: string) => {
    setSubmission({ state: 'sending', message: 'Posting your listing…' });
    const sender = accountHere();
    let listing: Listing;
    try {
      listing = await publishListingDraft(id);
      if (hasChangedHands(sender)) return;
    } catch (cause) {
      if (hasChangedHands(sender)) return;
      refused(cause, 'Could not post your listing. Try again.');
      return;
    }

    // Live from here on: nothing below may send it a second time. Photos are on it already.
    clearDraft();
    const media: FailedMedia[] = [
      ...(video ? [{ media: 'video' as const, file: video, refusal: null }] : []),
      ...(voiceOver ? [{ media: 'voice-over' as const, file: voiceOver, refusal: null }] : []),
    ];
    const failedMedia = await uploadMedia(listing, media);
    setSubmission({ state: 'done', listing, failedMedia, isRetrying: false });
  };

  const retryPhotos = async () => {
    if (submission.state !== 'done') return;
    const { listing, failedMedia } = submission;
    setSubmission({ ...submission, isRetrying: true });
    const stillFailedMedia = await uploadMedia(listing, failedMedia);
    setSubmission({ state: 'done', listing, failedMedia: stillFailedMedia, isRetrying: false });
  };

  const mediaProgress = mediaUpload && (
    <div className="flex flex-wrap items-center gap-3">
      <progress value={mediaUpload.fraction} max={1} className="w-full max-w-md" aria-label="Upload progress" />
      <p role="status" className="property-post-hint">
        {mediaUpload.fraction < 1
          ? `Uploading the ${mediaUpload.media}… ${Math.round(mediaUpload.fraction * 100)}%`
          : `Finishing the ${mediaUpload.media}…`}
      </p>
      {mediaUpload.fraction < 1 && (
        <button type="button" className="property-outline-button" onClick={() => sendingMedia.current?.abort()}>
          Cancel upload
        </button>
      )}
    </div>
  );

  if (submission.state === 'done') {
    return (
      <div className="property-container property-post">
        {mediaProgress}
        <PostDone
          listing={submission.listing}
          health={postedHealth(draft, draftPhotos.photos.filter((photo) => photo.status === 'uploaded').length)}
          listingsPath={returnPath}
          failedMedia={submission.failedMedia}
          isRetrying={submission.isRetrying}
          onRetry={() => void retryPhotos()}
        />
      </div>
    );
  }

  const isSending = submission.state === 'sending';
  const titles = isEditing ? { ...STEP_TITLES, ...EDIT_TITLES } : STEP_TITLES;
  const lead = (name: PostStep) => (isEditing ? EDIT_LEADS[name] : undefined) ?? STEP_LOOK[name].lead;

  if (editLoad.state !== 'ready') {
    return (
      <div className="property-container property-post">
        {editLoad.state === 'failed' ? (
          <p className="property-post-error" role="alert">
            {editLoad.message} <Link to={returnPath ?? RETURN_PATHS[0]!}>Back to my listings</Link>
          </p>
        ) : (
          <p role="status" className="property-post-hint">
            Opening your listing…
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="property-container property-post">
      <header className="property-post-header">
        <p className="property-post-eyebrow">{isEditing ? 'Edit your listing' : 'Post your property · Free'}</p>
        {isEditing || !returnPath ? null : (
          <Link className="property-post-textlink" to={returnPath}>
            Back to my listings
          </Link>
        )}
        {isEditing ? (
          <p className="property-post-hint">
            Continue saves each step to your listing straight away, and photos are saved as you add them. Most
            owners’ live listings show the change to buyers at once. An agent’s or builder’s can be hidden until we have
            checked it.
          </p>
        ) : null}
      </header>

      <div className="property-post-layout">
        <ol className="property-post-steps" aria-label="Steps">
          {steps.map((name, index) => (
            <li
              key={name}
              aria-current={index === stepIndex ? 'step' : undefined}
              data-done={index < stepIndex}
            >
              <span aria-hidden="true">{index < stepIndex ? <MarketplaceIcon name="check" className="h-3.5 w-3.5" /> : index + 1}</span>
              <span className="property-post-step-name">
                {titles[name]}
                {index < stepIndex && stepSummary(name, draft) ? (
                  <span className="property-post-step-summary">{stepSummary(name, draft)}</span>
                ) : null}
              </span>
              {index < stepIndex || (isEditing && index !== stepIndex) ? (
                <button
                  type="button"
                  className="property-post-textlink"
                  disabled={isSending}
                  onClick={() => goTo(name)}
                >
                  {isEditing && index > stepIndex ? 'Go to' : 'Edit'}<span className="sr-only"> {titles[name]}</span>
                </button>
              ) : null}
            </li>
          ))}
        </ol>

        <form
          className="property-post-card"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isSending) next();
          }}
        >
          <div className="property-post-card-head">
            <span className="property-post-card-icon" aria-hidden="true">
              <MarketplaceIcon name={STEP_LOOK[step].icon} className="h-6 w-6" />
            </span>
            <div>
              <h1 ref={heading} tabIndex={-1}>
                <span className="property-post-step-count">
                  Step {stepIndex + 1} of {steps.length}
                </span>
                {titles[step]}
              </h1>
              <p className="property-post-lead">{lead(step)}</p>
            </div>
          </div>

          {postAgain ? (
            <div role="region" aria-label="Posting again" className="property-post-resume">
              <p>
                <strong>You are posting {postAgain.listingCode} again.</strong> Your answers are copied. The
                photos stay with the old listing, so add them again on the photos step.
              </p>
              {postAgain.reason ? (
                <p>
                  <strong>What our team said:</strong> {postAgain.reason}
                </p>
              ) : null}
            </div>
          ) : null}

          {isUnopened ? (
            <div className="property-post-resume" role="alert">
              <p>
                <strong>We could not open your saved listing.</strong> Check your connection and try again.
              </p>
              <div className="property-post-resume-actions">
                <button
                  type="button"
                  className="property-primary-button"
                  disabled={isOpening}
                  onClick={() => open(openFailure.id)}
                >
                  {isOpening ? 'Trying…' : 'Try again'}
                </button>
                <button
                  type="button"
                  className="property-outline-button"
                  onClick={() => {
                    stopOpening();
                    setOpenFailure(null);
                    setDraft((current) => ({ ...current, serverId: '', serverKey: '' }));
                  }}
                >
                  Start a new one
                </button>
              </div>
            </div>
          ) : null}
          {/* A draft this browser kept is forgotten quietly; a link to one is answered. */}
          {openFailure?.isGone && openFailure.id === requestedDraft ? (
            <p className="property-post-error" role="alert">
              We could not find that saved listing. It may have been deleted.
            </p>
          ) : null}

          {elsewhere && !draft.serverId ? (
            <div className="property-post-resume" role="region" aria-label="Unfinished listing">
              <p>
                <strong>Continue where you left off?</strong> You started{' '}
                {elsewhere.title ? `“${elsewhere.title}”` : 'a listing'} and did not post it yet.
              </p>
              <div className="property-post-resume-actions">
                <button
                  type="button"
                  className="property-primary-button"
                  onClick={() => {
                    setElsewhere(null);
                    setParams({ draft: elsewhere.id });
                  }}
                >
                  Continue it
                </button>
                <button type="button" className="property-outline-button" onClick={() => setElsewhere(null)}>
                  Start a new one
                </button>
              </div>
            </div>
          ) : null}

          {step === 'basics' ? <BasicsStep draft={draft} errors={errors} update={update} isLocked={isEditing} onReferralRejectedChange={setIsReferralRejected} /> : null}
          {step === 'location' ? <LocationStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'details' ? (
            <DetailsStep draft={draft} errors={errors} update={update} />
          ) : null}
          {step === 'pricing' ? <PricingStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'photos' ? (
            <PhotosStep
              draft={draft}
              errors={errors}
              update={update}
              uploads={draftPhotos}
              photoProblem={photoProblem}
              onPhotoProblem={setPhotoProblem}
              video={video}
              onVideo={setVideo}
              voiceOver={voiceOver}
              onVoiceOver={setVoiceOver}
              postedListingId={isEditing ? draft.serverId : undefined}
            />
          ) : null}
          {step === 'amenities' ? (
            <AmenitiesStep draft={draft} errors={errors} update={update} />
          ) : null}
          {step === 'review' ? (
            <ReviewStep
              draft={draft}
              errors={errors}
              update={update}
              isSending={isSending}
              onEdit={goTo}
              earlier={steps.slice(0, stepIndex).map((name) => ({
                step: name,
                title: titles[name],
                summary: stepSummary(name, draft),
              }))}
            />
          ) : null}
          {/* An agent's draft already exists here, so the owner's letter can go up before posting. */}
          {step === 'review' && draft.serverId && (isEditing || draft.role === 'agent' || draft.role === 'builder') ? (
            <ListingDocuments listingId={draft.serverId} />
          ) : null}

          {submission.state === 'failed' ? (
            <p className="property-post-error property-post-submit-error" role="alert">
              {submission.message}
            </p>
          ) : null}

          {isEditing && changes.current !== savedChanges.current ? (
            <LeaveGuard isLeaving={() => changes.current === savedChanges.current} />
          ) : null}
          {mediaProgress}

          <div className="property-post-actions">
            {stepIndex > 0 ? (
              <button
                type="button"
                className="property-outline-button"
                disabled={isSending}
                onClick={() => goTo(steps[stepIndex - 1]!)}
              >
                <MarketplaceIcon name="arrow" className="property-post-back-arrow h-4 w-4" />
                Back
              </button>
            ) : null}
            {isEditing ? (
              <Link className="property-outline-button" to={returnPath ?? RETURN_PATHS[0]!}>
                Back to my listings
              </Link>
            ) : null}
            <button
              type="submit"
              className="property-primary-button"
              disabled={isSending || isOpening || isUnopened}
              aria-disabled={isSending}
            >
              {isSending ? submission.message : isOpening ? 'Opening your draft…' : step === 'review' ? (isEditing ? 'Save and finish' : 'Post listing') : 'Continue'}
              {isSending || isOpening ? null : <MarketplaceIcon name="arrow" className="h-4 w-4" />}
            </button>
          </div>

          <p className="property-post-hint" role="status">
            {isSending
              ? ''
              : isEditing
                ? 'Continue saves this step to your listing straight away.'
                : draft.serverId
                ? 'Saved to your account as you go, photos too, so you can finish on any device.'
                : canSave
                ? 'Saved on this device as you go.'
                : 'This browser is not saving your answers. Finish in one go, or allow site storage.'}
          </p>
        </form>

        <div className="property-post-side">
          <div className="property-post-score">
            <label htmlFor="post-score">
              <strong>Property score</strong>
              <span className="property-post-score-value">{propertyScore(draft)}%</span>
              <span>More detail, more enquiries.</span>
            </label>
            <progress id="post-score" value={propertyScore(draft)} max={100} />
          </div>
          <PostPreview
            draft={draft}
            photoCount={draftPhotos.photos.length}
            coverUrl={draftPhotos.photos[0]?.url ?? null}
            showCardOnPhone={step === 'photos' || step === 'amenities' || step === 'review'}
          />
        </div>
      </div>

      {isEditing ? null : (
        <p className="property-post-aside">
          Posting many listings? The <Link to="/agent">agent portal</Link> keeps them, your leads and referrals in one place.
        </p>
      )}

      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title="Sign in to post your property"
        onSignedIn={() => {
          setIsSigningIn(false);
          // Someone else than whose answers these are: the form begins again for them.
          if (holderId !== undefined && getSession()?.user.id !== holderId) return;
          // Carry on with what they pressed: the next step, or posting. Not over a draft the
          // account holds: its copy is read first, and may be newer than this one.
          if (isEditing || !(draft.serverId || requestedDraft)) void advance();
        }}
      />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PostPropertyPage;
export { RouteErrorBoundary as ErrorBoundary };
