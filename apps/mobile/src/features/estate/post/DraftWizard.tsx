import { useCallback, useEffect, useRef, useState } from 'react';
import { Stack, router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibilityInfo, Alert, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import type { Listing } from '@buybuild/contracts/types';
import { postedHealth } from '@buybuild/utils/listing-form/post-health';
import { EMPTY_DRAFT, postSteps, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StepProgress } from '@/features/ui/StepProgress';
import { StickyAction } from '@/features/ui/StickyAction';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { ownerRoleProblem } from '@/features/professional/applicationState';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';
import {
  deleteListing,
  getOwnListing,
  listMyListings,
  publishListingDraft,
  startListingDraft,
  updateListing,
  uploadListingVideo,
} from '../estate.client';
import { ownListingHref } from '../ownListingCard';
import {
  DRAFT_STEPS,
  canSaveQuietly,
  canSaveStep,
  errorsFor,
  nextStep,
  openingStep,
  pickDraft,
  saveDraft,
  savePlan,
  type DraftStep,
  type StepErrors,
  type WizardStep,
} from './draftFlow';
import { EditDone } from './EditDone';
import { PostDone } from './PostDone';
import { publishDraft, sendVideo, type FailedVideo, type PickedVideo, type PublishApi } from './publishFlow';
import {
  canEdit,
  editedNotice,
  editExplainer,
  openForEdit,
  saveEdit,
  type EditBaseline,
  type EditSession,
  type PostAgainNotice,
} from './editFlow';
import { refusalErrorsOn, type HeldRefusal, type Refusal } from './postErrors';
import { useDraftPhotos } from './useDraftPhotos';
import { OnAndroidBack, OnBackground, useLeaveGuard } from './useLeaveGuard';
import { backAction, createQuietSaves } from './wizardLeave';
import { stepCopy } from './stepPlan';
import { usePincodeLookup } from './usePincodeLookup';
import { AmenitiesStep } from './steps/AmenitiesStep';
import { advisedRefusal } from './postingErrors';
import { BasicsFields } from './steps/BasicsStep';
import { LocationFields } from './steps/LocationStep';
import { DetailsStep } from './steps/DetailsStep';
import { PhotosStep } from './steps/PhotosStep';
import { PricingStep } from './steps/PricingStep';
import { ReviewStep } from './steps/ReviewStep';
import { ReviewHero } from './steps/review/ReviewHero';
import { PostAgainBanner } from './PostAgainBanner';

const API: PublishApi = {
  start: startListingDraft,
  update: updateListing,
  remove: deleteListing,
  publish: publishListingDraft,
  listMine: listMyListings,
  uploadVideo: uploadListingVideo,
};

/** An edit is saved to the posted listing itself, and the server's answer says whether it went back to review. */
const EDIT_API = { update: updateListing };

/** Said once as the draft opens, and shown under the step it opens on. */
const RESUMED_NOTE = 'Carrying on with the draft saved to your account.';

const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/'));

type Load = { state: 'loading' } | { state: 'failed'; message: string } | { state: 'ready'; openedAt: DraftStep; isResumed: boolean; isMissing: boolean };
/** The draft asked for (or else the account's newest) as the form holds it, or null to start a new one; missing when the one asked for is gone. */
async function loadSavedDraft(wantedId?: string): Promise<{ saved: OwnerListingDraft | null; isMissing: boolean }> {
  const id = pickDraft(await listMyListings(), wantedId);
  const owned = id ? await getOwnListing(id) : null;
  // Posted in the meantime (here or elsewhere): start a new one instead.
  const saved = owned?.status === 'draft' ? fromOwnedListing(owned) : null;
  return { saved, isMissing: Boolean(wantedId) && saved?.serverId !== wantedId };
}

/** A posted listing opened for editing; a draft is finished in the wizard instead, and a taken-down one is posted again. */
async function loadForEdit(id: string): Promise<{ kind: 'edit'; session: EditSession; status: string } | { kind: 'draft' }> {
  const owned = await getOwnListing(id);
  if (owned.status === 'draft') return { kind: 'draft' };
  if (!canEdit(owned.status)) throw new Error('A taken-down or archived listing cannot be edited. Post it again from My listings.');
  return { kind: 'edit', session: openForEdit(owned), status: owned.status };
}

/** Saved edits to a posted listing, and a video picked on the way that may still have to go up. */
interface Edited {
  notice: string;
  failedVideo: FailedVideo | null;
  isRetrying: boolean;
}

/** The listing once posted, and whether its video still has to go up. */
interface Posted {
  listing: Listing;
  failedVideo: FailedVideo | null;
  isRetrying: boolean;
}

interface DraftWizardProps {
  /** A draft opened from My listings; otherwise the account's newest draft is carried on. */
  draftId?: string;
  /** A posted listing opened from My listings to edit; its answers are saved as they are left, only what changed. */
  editId?: string;
  /** The step to open at ("Add photos"); a draft never opens past a step it has not answered. */
  startStep?: DraftStep;
  /** Set when this draft was started from a taken-down listing: shown above the form. */
  postAgain?: PostAgainNotice | null;
  /** The signed-in number: the review's second number may not be the same one. */
  accountPhone?: string;
}

/**
 * Post a property on a server draft: the shared form's seven steps for every
 * kind, saved to the account as they are left and carried on from any device,
 * then posted from the review, with a picked video sent after (as the website does).
 */
export function DraftWizard({ draftId, editId, startStep, postAgain = null, accountPhone }: DraftWizardProps) {
  const isEditing = editId !== undefined;
  const c = useColors();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user } = useSession();
  // A registered agent or builder cannot post as Owner; known here so it is said before a save, not after.
  const application = useMyAgentApplication(user?.id ?? null);
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [draft, setDraft] = useState<OwnerListingDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState<WizardStep>('basics');
  const { isScrolled, scrolling } = useScrolled(step);
  const [showErrors, setShowErrors] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Photos go to the draft as they are picked; Next waits for them, with the reason shown until they are up.
  const photos = useDraftPhotos(draft.serverId);
  const [isHoldShown, setHoldShown] = useState(false);
  // Kept on the phone until the listing is posted; then it goes up, as on the website.
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [posted, setPosted] = useState<Posted | null>(null);
  const [edited, setEdited] = useState<Edited | null>(null);
  /** What the server holds for each answer of a posted listing, as of the last load or save. */
  const baseline = useRef<EditBaseline>({ patch: {}, sent: {} });
  const [editStatus, setEditStatus] = useState('');
  /** An edit that the server sent back to our team: said when the edit is done. */
  const isAwaitingCheck = useRef(false);
  /** The server's refusal of an answer, shown on it until it is changed. */
  const [serverErrors, setServerErrors] = useState<HeldRefusal | null>(null);
  // Set before the first await, so a second tap before the re-render cannot start a second draft.
  const inFlight = useRef(false);
  const heading = useRef<Text>(null);
  const { markSaved, leave } = useLeaveGuard();
  const [quietSaves] = useState(createQuietSaves);

  const update = useCallback((patch: Partial<OwnerListingDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setServerErrors((current) =>
      current && { ...current, errors: Object.fromEntries(Object.entries(current.errors).filter(([field]) => !(field in patch))) },
    );
  }, []);

  const [attempt, setAttempt] = useState(0);

  // The account's newest draft, read from the server: the same one the website carries on.
  useEffect(() => {
    let isCurrent = true;
    if (editId) {
      loadForEdit(editId)
        .then((result) => {
          if (!isCurrent) return;
          if (result.kind === 'draft') return router.replace(ownListingHref(editId, 'draft', startStep));
          baseline.current = result.session.baseline;
          setDraft(result.session.draft);
          markSaved(result.session.draft);
          const openedAt = openingStep(result.session.draft, { wanted: startStep, isEditing: true });
          setStep(openedAt);
          setEditStatus(result.status);
          setLoad({ state: 'ready', openedAt, isResumed: false, isMissing: false });
        })
        .catch((cause: unknown) => {
          if (isCurrent) setLoad({ state: 'failed', message: cause instanceof Error ? cause.message : 'Could not open this listing.' });
        });
      return () => {
        isCurrent = false;
      };
    }
    loadSavedDraft(draftId)
      .then(({ saved, isMissing }) => {
        if (!isCurrent) return;
        setDraft(saved ?? EMPTY_DRAFT);
        markSaved(saved ?? EMPTY_DRAFT);
        const openedAt = saved ? openingStep(saved, { wanted: startStep, isEditing: false, accountPhone }) : 'basics';
        setStep(openedAt);
        setLoad({ state: 'ready', openedAt, isResumed: saved !== null, isMissing });
      })
      .catch((cause: unknown) => {
        if (isCurrent) setLoad({ state: 'failed', message: cause instanceof Error ? cause.message : 'Could not load your saved listing.' });
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt, draftId, editId, startStep, accountPhone, markSaved]);

  const place = usePincodeLookup(draft, step === 'location', update);

  // A new step moves the screen reader to its heading, as the website moves focus.
  useEffect(() => {
    const node = heading.current ? findNodeHandle(heading.current) : null;
    if (load.state === 'ready' && node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [step, load.state]);

  // The note is under the fields, out of sight on a long step, so it is also said.
  useEffect(() => {
    if (load.state === 'ready' && load.isResumed && !load.isMissing) AccessibilityInfo.announceForAccessibility(RESUMED_NOTE);
  }, [load]);

  const retry = () => {
    setLoad({ state: 'loading' });
    setAttempt((count) => count + 1);
  };

  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  if (load.state === 'loading') {
    return (
      <View style={[styles.screen, { backgroundColor: c.page }]}>
        <ScreenHeader leading="close" isPinned />
        <View style={[styles.loading, sides]}>
          <LoadingSkeleton label={isEditing ? 'Opening your listing' : 'Looking for your saved listing'} variant="row" count={3} />
        </View>
      </View>
    );
  }
  if (load.state === 'failed') {
    return (
      <View style={[styles.screen, { backgroundColor: c.page }]}>
        <ScreenHeader leading="close" isPinned />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.fill}>
          <ScreenState kind="error" title={isEditing ? 'Could not open your listing' : 'Could not load your listing'} message={load.message} action={{ label: 'Try again', onPress: retry }} />
        </ScrollView>
      </View>
    );
  }

  // Only the server's ids are taken from a save: answers changed while it was in flight are kept.
  const keepIds = (saved: OwnerListingDraft) =>
    setDraft((current) => ({ ...current, serverId: saved.serverId, serverKey: saved.serverKey }));

  // A replaced draft took its photos with it: the ones picked here go up again to the new one.
  const keepStarted = (isRestart: boolean) => (started: OwnerListingDraft) => {
    keepIds(started);
    if (!isRestart) return;
    const lost = photos.queue.restart(started.serverId);
    if (lost > 0) {
      photos.setProblem(
        `${lost === 1 ? 'One photo' : `${lost} photos`} from your saved listing could not be kept when it changed. Add ${lost === 1 ? 'it' : 'them'} again.`,
      );
    }
  };

  // A refused save or post: the sentence under the step, and on the answer it is about, which is then shown.
  const showRefusal = (refusal: Refusal) => {
    setSaveError(refusal.message);
    AccessibilityInfo.announceForAccessibility(refusal.message);
    const named = refusal.step ? DRAFT_STEPS.find((each) => each === refusal.step) : undefined;
    if (!refusal.field || !named) return;
    setServerErrors({ step: named, errors: { [refusal.field]: refusal.message } });
    setStep(named);
    setShowErrors(true);
  };

  const save = async (to: DraftStep, from: DraftStep) => {
    if (inFlight.current) return;
    inFlight.current = true;
    // The step is locked while it saves, so nothing typed now is left out of the save.
    Keyboard.dismiss();
    setSaving(true);
    setSaveError('');
    try {
      await quietSaves.settled();
      if (isEditing) {
        const result = await saveEdit(draft, baseline.current, EDIT_API);
        baseline.current = result.baseline;
        isAwaitingCheck.current ||= result.isAwaitingCheck;
      } else {
        // The id is kept as soon as the draft starts, so a failed save retried does not start another.
        const onStarted = keepStarted(savePlan(draft).kind === 'restart');
        keepIds(await saveDraft(draft, API, onStarted, from));
      }
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      // An edit sends the title and description from any step; a draft only from the photos step on.
      markSaved(draft, { from: isEditing ? 'review' : from, accountPhone });
      setShowErrors(false);
      setHoldShown(false);
      setStep(to);
    } catch (cause) {
      showRefusal(advisedRefusal(cause, 'Could not save your answers. Try again.'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  // The review's answers are saved to the posted listing, then a picked video is sent; nothing is posted again.
  const finishEdit = async () => {
    try {
      const result = await saveEdit(draft, baseline.current, EDIT_API);
      baseline.current = result.baseline;
      isAwaitingCheck.current ||= result.isAwaitingCheck;
    } catch (cause) {
      showRefusal(advisedRefusal(cause, 'Could not save your changes. Try again.'));
      return;
    }
    const failedVideo = video ? await sendVideo(draft.serverId, video, API) : null;
    void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    void queryClient.invalidateQueries({ queryKey: ['listing'] });
    setVideo(null);
    setEdited({ notice: editedNotice(isAwaitingCheck.current), failedVideo, isRetrying: false });
    setStep('done');
  };

  // The review's answers are saved, the draft posted, then the video sent. A refused post keeps the draft.
  const post = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setSaveError('');
    try {
      await quietSaves.settled();
      if (isEditing) return await finishEdit();
      const result = await publishDraft(draft, video, API, keepStarted(savePlan(draft).kind === 'restart'));
      keepIds(result.saved);
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      if (result.kind === 'failed') {
        showRefusal(result.refusal);
        return;
      }
      setPosted({ listing: result.listing, failedVideo: result.failedVideo, isRetrying: false });
      setVideo(null);
      setStep('done');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  // Live already: only the video is sent again, never the listing.
  const retryVideo = async () => {
    if (!posted?.failedVideo || inFlight.current) return;
    inFlight.current = true;
    const { listing, failedVideo } = posted;
    setPosted({ ...posted, isRetrying: true });
    const still = await sendVideo(listing.id, failedVideo.video, API);
    inFlight.current = false;
    setPosted({ listing, failedVideo: still, isRetrying: false });
    AccessibilityInfo.announceForAccessibility(still ? 'The video did not upload.' : 'The video is on your listing.');
  };

  // Live already: only the video is sent again, never the changes.
  const retryEditVideo = async () => {
    if (!edited?.failedVideo || inFlight.current) return;
    inFlight.current = true;
    setEdited({ ...edited, isRetrying: true });
    const still = await sendVideo(draft.serverId, edited.failedVideo.video, API);
    inFlight.current = false;
    setEdited({ ...edited, failedVideo: still, isRetrying: false });
    AccessibilityInfo.announceForAccessibility(still ? 'The video did not upload.' : 'The video is on your listing.');
  };

  const next = (from: DraftStep) => {
    if (inFlight.current) return;
    const errors = Object.values(errorsFor(from, draft, accountPhone));
    if (errors.length > 0) {
      setShowErrors(true);
      AccessibilityInfo.announceForAccessibility(errors[0] ?? '');
      return;
    }
    const notOwner = from === 'basics' ? ownerRoleProblem(draft.role, application.data, user?.role) : null;
    if (notOwner) {
      setSaveError(notOwner);
      AccessibilityInfo.announceForAccessibility(notOwner);
      return;
    }
    // The review holds too, as on the website: nothing is posted while a photo is still going up.
    if ((from === 'photos' || from === 'review') && photos.hold) {
      setHoldShown(true);
      AccessibilityInfo.announceForAccessibility(photos.hold);
      return;
    }
    const to = nextStep(from);
    const go = () => void (to === null ? post() : save(to, from));
    if (isEditing || savePlan(draft).kind !== 'restart') return go();
    // Purpose and who is posting are fixed on a draft: changing them replaces it, photos and all.
    Alert.alert(
      'Start a new draft?',
      'Changing rent or sale, or who is posting, replaces your saved draft. Anything saved on it, photos included, is deleted.',
      [
        { text: 'Keep it as it was', style: 'cancel' },
        { text: 'Start a new draft', style: 'destructive', onPress: go },
      ],
    );
  };

  // Back saves the step too when its answers are complete; unfinished ones wait for Next, as before.
  const goBack = (from: DraftStep, to: DraftStep) => {
    if (inFlight.current) return;
    if (canSaveStep(from, draft, isEditing, accountPhone)) return void save(to, from);
    setHoldShown(false);
    setStep(to);
  };

  const uploadedPhotos = photos.photos.filter((photo) => photo.status === 'uploaded').length;

  if (step === 'done' && edited) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true }} />
        <EditDone
          headingRef={heading}
          notice={edited.notice}
          isVideoFailed={edited.failedVideo !== null}
          videoRefusal={edited.failedVideo?.refusal}
          isRetrying={edited.isRetrying}
          onRetry={() => void retryEditVideo()}
        />
      </>
    );
  }
  if (step === 'done' && posted) {
    return (
      <>
        <Stack.Screen options={{ headerShown: true }} />
        <PostDone
          headingRef={heading}
          listing={posted.listing}
          health={postedHealth(draft, uploadedPhotos)}
          isVideoFailed={posted.failedVideo !== null}
          videoRefusal={posted.failedVideo?.refusal}
          isRetrying={posted.isRetrying}
          onRetry={() => void retryVideo()}
        />
      </>
    );
  }
  // 'done' is reached only by posting; anything else is the review again.
  if (step === 'done') return null;

  const errors: StepErrors = { ...refusalErrorsOn(serverErrors, step), ...(showErrors ? errorsFor(step, draft, accountPhone) : {}) };
  const isLooking = place.isLooking;
  const steps = postSteps(draft);
  const stepNumber = steps.indexOf(step) + 1;
  const copy = step === 'review' ? null : stepCopy(step, draft);
  // Said until every photo is up; it goes by itself after a Retry or a Remove.
  const firstError = Object.values(errors)[0] ?? (isHoldShown && (step === 'photos' || step === 'review') ? photos.hold : '');
  const gone = load.isMissing ? `That draft was already posted or removed${load.isResumed ? ', so your newest draft is open instead' : ''}.` : '';
  // What an edit does, said where the owner starts and where they save.
  const explainer = isEditing && (step === 'basics' || step === 'review' || step === load.openedAt) ? editExplainer(draft.role, editStatus) : '';

  // Both ways out of the form ask first when something would be lost.
  const close = () => {
    const unsentPhotos = [...photos.photos, ...photos.floorPlans].filter((photo) => photo.status !== 'uploaded').length;
    leave({ draft, unsentPhotos, hasVideo: video !== null, isEditing }, () => {
      // Photos go up without a step save, so the screens behind are told on the way out.
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      void queryClient.invalidateQueries({ queryKey: ['listing'] });
      closeForm();
    });
  };

  // The Back button and Android's Back: one step, and out from the first.
  const pressBack = () => {
    const action = backAction(step, isSaving);
    if (action.kind === 'step') goBack(step, action.to);
    if (action.kind === 'leave') close();
    return true;
  };

  // A draft's answers are saved as the app goes away, so they are there if the phone closes it.
  const saveQuietly = () => {
    if (inFlight.current || !canSaveQuietly(draft, isEditing)) return;
    const kept = draft;
    // As from the review, so a title or description already typed goes too.
    quietSaves.run(async () => {
      await saveDraft(kept, API, undefined, 'review');
      markSaved(kept, { from: 'review', accountPhone });
    });
  };

  const notes = [explainer, step === load.openedAt ? gone : ''].filter(Boolean);
  const fields = { draft, errors, update };

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: c.page }]}>
      <OnAndroidBack onBack={pressBack} />
      <OnBackground run={saveQuietly} />
      {/* Keyed by step, so each step opens at its top rather than where the last one was scrolled to. */}
      <ScrollView key={step} {...scrolling} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        {copy ? (
          <>
            <ScreenHeader
              leading="back"
              onLeading={pressBack}
              isRightIcon
              right={
                <View style={styles.place}>
                  <Text style={[textStyles.body, styles.count, { color: c.muted }]}>
                    {stepNumber} of {steps.length}
                  </Text>
                  <RoundIconButton icon="close" label="Close" variant="plain" onPress={close} />
                </View>
              }
              below={<StepProgress step={stepNumber} total={steps.length} />}
            />
            {/* Drawn here, not by the header: a new step sends the screen reader to it. */}
            <View style={sides}>
              <Text ref={heading} style={[textStyles.title, styles.title, { color: c.ink }]} accessibilityRole="header">
                {copy.title}
              </Text>
              {copy.lead ? <Text style={[textStyles.body, styles.lead, { color: c.muted }]}>{copy.lead}</Text> : null}
            </View>
          </>
        ) : (
          <ReviewHero
            draft={draft}
            photos={photos.photos}
            token={photos.token}
            step={stepNumber}
            total={steps.length}
            headingRef={heading}
            onBack={pressBack}
            onClose={close}
          />
        )}

        <View style={[sides, isSaving && styles.locked]}>
          {notes.map((note) => (
            <Text key={note} style={[textStyles.body, styles.note, { color: c.ink }]}>
              {note}
            </Text>
          ))}
          {postAgain && step === 'basics' ? <PostAgainBanner notice={postAgain} /> : null}

          {step === 'basics' ? <BasicsFields {...fields} isLocked={isEditing} /> : null}
          {step === 'location' ? (
            <LocationFields {...fields} isLooking={isLooking} localities={place.localities} failure={place.failure} onRetry={place.onRetry} />
          ) : null}
          {step === 'details' ? <DetailsStep {...fields} /> : null}
          {step === 'pricing' ? <PricingStep {...fields} /> : null}
          {step === 'photos' ? <PhotosStep {...fields} photos={photos} video={video} onVideo={setVideo} /> : null}
          {step === 'amenities' ? <AmenitiesStep {...fields} /> : null}
          {step === 'review' ? <ReviewStep {...fields} photoCount={uploadedPhotos} onEdit={(to) => goBack('review', to)} /> : null}
          {load.isResumed && !load.isMissing && step === load.openedAt ? (
            <Text style={[textStyles.body, styles.resumed, { color: c.ink }]}>{RESUMED_NOTE}</Text>
          ) : null}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      <StickyAction>
        <View style={styles.footer}>
          {saveError ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {saveError}
            </Text>
          ) : null}
          {/* A long step's first problem may be scrolled out of sight; it is said here too (announced already by Next). */}
          {firstError && !saveError ? <Text style={[textStyles.body, { color: c.danger }]}>{firstError}</Text> : null}
          <Button
            label={saveError ? 'Try again' : step === 'review' ? (isEditing ? 'Save changes' : 'Post listing') : 'Save and continue'}
            onPress={() => next(step)}
            isLoading={isSaving}
            // Until the pincode is checked there is no city yet, and Next would wrongly say it is unknown.
            disabled={isSaving || (step === 'location' && isLooking)}
            accessibilityHint={step === 'location' && isLooking ? 'Waiting while the pincode is checked' : undefined}
          />
        </View>
      </StickyAction>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flexGrow: 1 },
  loading: { paddingTop: 32 },
  page: { paddingBottom: 40 },
  place: { flexDirection: 'row', alignItems: 'center' },
  count: { paddingHorizontal: 4 },
  title: { marginTop: 32 },
  lead: { marginTop: 6 },
  note: { marginTop: 16 },
  resumed: { marginTop: 32 },
  locked: { pointerEvents: 'none' },
  footer: { gap: 12 },
});
