import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  EMPTY_DRAFT,
  postSteps,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ownerRoleProblem } from '@/features/professional/applicationState';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { usePush } from '@/features/notifications/PushProvider';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';
import {
  DRAFT_STEPS,
  beforeRestart,
  canSaveQuietly,
  canSaveStep,
  errorsFor,
  firstProblem,
  nextStep,
  saveDraft,
  savePlan,
  type DraftStep,
  type StepErrors,
  type WizardStep,
} from './draftFlow';
import { UploadProgress } from '@/features/ui/UploadProgress';
import { useUpload } from '@/lib/useUpload';
import { publishDraft, sendVideo, type PickedVideo } from './publishFlow';
import {
  editBadge,
  editedNotice,
  editExplainer,
  placeNote,
  saveEdit,
  type EditBaseline,
  type PostAgainNotice,
} from './editFlow';
import { PHOTO_LOADING_HOLD, PHOTO_LOAD_HOLD } from './photoQueue';
import { canRetryPhoto } from './photoTile';
import { refusalErrorsOn, type HeldRefusal, type Refusal } from './postErrors';
import { useDraftPhotos } from './useDraftPhotos';
import { OnAndroidBack, OnBackground, useLeaveGuard } from './useLeaveGuard';
import { backAction, createQuietSaves } from './wizardLeave';
import { draftCard, draftLine } from './draftCard';
import { fixLine, hasRules, isOnRules, stepCopy, stepName } from './stepPlan';
import { usePincodeLookup } from './usePincodeLookup';
import { asksReferralCode } from './referralCode';
import { useReferralCode } from './useReferralCode';
import { advisedRefusal } from './postingErrors';
import { isWhoFirst } from './steps/BasicsStep';
import { StartNewDraftSheet } from './StartNewDraftSheet';
import { GONE_NOTE, RESUMED_NOTE, useDraftLoad, useStepVoice } from './useDraftLoad';
import { API, EDIT_API } from './wizardData';
import { WizardFooter } from './WizardFooter';
import { WizardDone, type Outcome } from './WizardDone';
import { WizardHeader } from './WizardHeader';
import { WizardScroll } from './WizardScroll';
import { WizardStates } from './WizardStates';
import { WizardSteps } from './WizardSteps';

const closeForm = () => (router.canGoBack() ? router.back() : router.replace('/'));

interface DraftWizardProps {
  /** A draft opened from My listings; otherwise the account's newest draft is offered beside a new one. */
  draftId?: string;
  /** A posted listing opened from My listings to edit; its answers are saved as they are left, only what changed. */
  editId?: string;
  /** The step to open at ("Add photos"); a draft never opens past a step it has not answered. */
  startStep?: DraftStep;
  /** What a new listing is, from the tile tapped on My listings; a saved draft keeps its own. */
  startKind?: OwnerListingDraft['category'];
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
export function DraftWizard({
  draftId,
  editId,
  startStep,
  startKind,
  postAgain = null,
  accountPhone,
}: DraftWizardProps) {
  const isEditing = editId !== undefined;
  const c = useColors();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { offer: offerPush } = usePush();
  // A registered agent or builder cannot post as Owner; known here so it is said before a save, not after.
  const application = useMyAgentApplication(user?.id ?? null);
  const [draft, setDraft] = useState<OwnerListingDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState<WizardStep>('basics');
  const [showErrors, setShowErrors] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const [shownProblems, setShownProblems] = useState<string[]>([]);
  const [isSaving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Photos go to the draft as they are picked; Next waits for them, with the reason shown until they are up.
  const photos = useDraftPhotos(draft.serverId);
  const [isHoldShown, setHoldShown] = useState(false);
  // Kept on the phone until the listing is posted; then it goes up, as on the website.
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const videoUpload = useUpload();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** What the server holds for each answer of a posted listing, as of the last load or save. */
  const baseline = useRef<EditBaseline>({ patch: {}, sent: {} });
  const [editStatus, setEditStatus] = useState('');
  /** An edit that the server sent back to our team: said when the edit is done. */
  const isAwaitingCheck = useRef(false);
  /** The server's refusal of an answer, shown on it until it is changed. */
  const [serverErrors, setServerErrors] = useState<HeldRefusal | null>(null);
  /** Step 6 is two pages where the owner sets rules; this is the second. */
  const [isRulesPage, setRulesPage] = useState(false);
  const [isAskingRestart, setAskingRestart] = useState(false);
  /** What the saved draft said, for the question to name what changed. */
  const [beforeAsking, setBeforeAsking] = useState<OwnerListingDraft | null>(null);
  // Set before the first await, so a second tap before the re-render cannot start a second draft.
  const inFlight = useRef(false);
  /** Next was just refused and its problem not yet said. A step opened later, or the server's refusal, says its own words. */
  const isUnsaid = useRef(false);
  /** The answers from before a change that would replace the draft, for "Keep it as it was". */
  const asItWas = useRef<OwnerListingDraft | null>(null);
  const { markSaved, leave } = useLeaveGuard();
  const [quietSaves] = useState(createQuietSaves);

  const update = useCallback((patch: Partial<OwnerListingDraft>) => {
    // It was about the answers before this one.
    setSaveError('');
    setDraft((current) => {
      const changed = { ...current, ...patch };
      asItWas.current = beforeRestart(asItWas.current, current, changed);
      return changed;
    });
    setServerErrors(
      (current) =>
        current && {
          ...current,
          errors: Object.fromEntries(
            Object.entries(current.errors).filter(([field]) => !(field in patch)),
          ),
        },
    );
  }, []);

  const { load, retry, startNew, carryOn } = useDraftLoad({
    draftId,
    editId,
    startStep,
    startKind,
    accountPhone,
    markSaved,
    setDraft,
    setStep,
    setEditStatus,
    baseline,
  });

  const place = usePincodeLookup(draft, step === 'location', update);
  const referral = useReferralCode(draft);

  const isWho = isWhoFirst(draft.role);
  const isRules = step === 'amenities' && isRulesPage && hasRules(draft);
  const heading = useStepVoice(load, step, `${isWho} ${isRules}`);

  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  if (load.state !== 'ready') {
    return (
      <WizardStates
        load={load}
        isEditing={isEditing}
        onRetry={retry}
        onContinue={carryOn}
        onStartNew={startNew}
      />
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
    setRulesPage(isOnRules(refusal.field, draft));
    setStep(named);
    setShowErrors(true);
    setRefusals((count) => count + 1);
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
    const failedVideo = video
      ? await sendVideo(draft.serverId, video, API, videoUpload.start())
      : null;
    void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    void queryClient.invalidateQueries({ queryKey: ['listing'] });
    setVideo(null);
    const badge = editBadge(editStatus, isAwaitingCheck.current);
    setOutcome({
      kind: 'edited',
      notice: editedNotice(isAwaitingCheck.current, badge === 'Live'),
      badge,
      failedVideo,
    });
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
      const result = await publishDraft(
        draft,
        video,
        API,
        keepStarted(savePlan(draft).kind === 'restart'),
        videoUpload.start(),
      );
      keepIds(result.saved);
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      if (result.kind === 'failed') {
        showRefusal(result.refusal);
        return;
      }
      setOutcome({ kind: 'posted', listing: result.listing, failedVideo: result.failedVideo });
      setVideo(null);
      setStep('done');
      offerPush();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const advance = (from: DraftStep) => {
    const to = nextStep(from);
    if (to === 'amenities') setRulesPage(false);
    void (to === null ? post() : save(to, from));
  };

  // The draft keeps the code it starts with, so the code is checked before that. Next is locked meanwhile.
  const advancePastCode = async () => {
    inFlight.current = true;
    Keyboard.dismiss();
    setSaving(true);
    const isRefused = await referral.isRefused();
    inFlight.current = false;
    setSaving(false);
    if (!isRefused) return advance('basics');
    isUnsaid.current = true;
    setRefusals((count) => count + 1);
  };

  // Only the page knows which problem comes first on it.
  const nameProblems = (words: string[]) => {
    setShownProblems(words);
    if (!isUnsaid.current) return;
    isUnsaid.current = false;
    AccessibilityInfo.announceForAccessibility(firstProblem(errors, words) ?? '');
  };

  const next = (from: DraftStep) => {
    if (inFlight.current) return;
    // The last failure would hide what stops this one, such as a photo still going up.
    setSaveError('');
    // Step 6 is checked and saved from its last page.
    if (from === 'amenities' && !isRules && hasRules(draft)) return setRulesPage(true);
    if (Object.keys(errorsFor(from, draft, accountPhone)).length > 0) {
      setShowErrors(true);
      isUnsaid.current = true;
      setRefusals((count) => count + 1);
      return;
    }
    // Not on a posted listing: who posted it is fixed there, and the server takes the edit.
    const notOwner =
      from === 'basics' && !isEditing
        ? ownerRoleProblem(draft.role, application.data, user?.role)
        : null;
    if (notOwner) {
      setSaveError(notOwner);
      AccessibilityInfo.announceForAccessibility(notOwner);
      return;
    }
    if (from === 'basics' && asksReferralCode(draft)) return void advancePastCode();
    // The review holds too, as on the website: nothing is posted while a photo is still going up.
    if ((from === 'photos' || from === 'review') && photos.hold) {
      setHoldShown(true);
      // The list is read again here too: the review has no "Load them again".
      const isReloading = photos.hold === PHOTO_LOAD_HOLD;
      if (isReloading) {
        photos.setProblem('');
        void photos.queue.reload();
      }
      AccessibilityInfo.announceForAccessibility(isReloading ? PHOTO_LOADING_HOLD : photos.hold);
      return;
    }
    // Purpose and who is posting are fixed on a draft: changing them replaces it, photos and all.
    if (!isEditing && savePlan(draft).kind === 'restart') {
      setBeforeAsking(asItWas.current);
      setAskingRestart(true);
      return;
    }
    advance(from);
  };

  // Back saves the step too when its answers are complete; unfinished ones wait for Next, as before.
  const goBack = (from: DraftStep, to: DraftStep) => {
    if (inFlight.current) return;
    if (canSaveStep(from, draft, isEditing, accountPhone)) return void save(to, from);
    setHoldShown(false);
    setStep(to);
  };

  if (step === 'done' && outcome) {
    return (
      <WizardDone
        outcome={outcome}
        draft={draft}
        photos={photos.photos}
        token={photos.token}
        headingRef={heading}
        listingCode={load.listingCode}
      />
    );
  }
  // 'done' is reached only by posting; anything else is the review again.
  if (step === 'done') return null;

  const found: StepErrors = {
    ...refusalErrorsOn(serverErrors, step),
    ...(step === 'basics' && referral.refusal ? { referralCode: referral.refusal } : {}),
    ...(showErrors ? errorsFor(step, draft, accountPhone) : {}),
  };
  // Under the pincode the page says why the lookup failed, so the bar has to use those words.
  const errors: StepErrors =
    step === 'location' && found.pincode && place.failure
      ? { ...found, pincode: place.failure }
      : found;
  const isLooking = step === 'location' && place.isLooking;
  const steps = postSteps(draft);
  const stepNumber = steps.indexOf(step) + 1;
  const failedPhotos = photos.photos.flatMap((photo, index) =>
    photo.status === 'failed' ? [index + 1] : [],
  );
  const refusedPhotos = photos.photos.flatMap((photo, index) =>
    photo.status === 'failed' && !canRetryPhoto(photo) ? [index + 1] : [],
  );
  const isPhotos = step === 'photos';
  // Not over a new listing, or another draft, opened in its place.
  const copied = load.isAsked ? postAgain : null;
  const copy = stepCopy(step, draft, {
    isRules,
    isWho,
    isEditing,
    isPostAgain: copied !== null,
    listingCode: load.listingCode,
    summary: draftLine(draft),
    problems: failedPhotos.length > 0 ? failedPhotos.length + Object.keys(errors).length : 0,
  });
  // Said until every photo is up; it goes by itself after a Retry or a Remove.
  const hold = isHoldShown && (isPhotos || step === 'review') ? photos.hold : '';
  const fixes = isPhotos
    ? fixLine(
        isHoldShown || Object.keys(errors).length > 0 ? failedPhotos : [],
        errors,
        refusedPhotos,
      )
    : '';
  const firstError = fixes || (firstProblem(errors, shownProblems) ?? hold);
  const gone = load.isMissing ? GONE_NOTE : '';
  // What an edit does, said where the owner starts and where they save.
  const explainer =
    isEditing && (step === 'basics' || step === 'review' || step === load.openedAt)
      ? editExplainer(draft.role, editStatus)
      : '';

  // Both ways out of the form ask first when something would be lost.
  const close = () => {
    const unsentPhotos = [...photos.photos, ...photos.floorPlans].filter(
      (photo) => photo.status !== 'uploaded',
    ).length;
    leave(
      { draft, unsentPhotos, hasVideo: video !== null || photos.isVideoPreparing, isEditing },
      () => {
        // Photos go up without a step save, so the screens behind are told on the way out.
        void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
        void queryClient.invalidateQueries({ queryKey: ['listing'] });
        closeForm();
      },
    );
  };

  // The Back button and Android's Back: one step, and out from the first.
  const pressBack = () => {
    if (isRules && !isSaving) {
      setRulesPage(false);
      return true;
    }
    const action = backAction(step, isSaving);
    if (action.kind === 'step') {
      // Back from the review is to step 6's last page, not its first.
      setRulesPage(true);
      goBack(step, action.to);
    }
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

  // On the first step the explainer sits under the answers that are fixed; elsewhere it is in the header.
  const notes = [
    step === 'basics' ? '' : explainer,
    placeNote(isEditing, step),
    step === load.openedAt ? gone : '',
  ].filter(Boolean);
  const fields = { draft, errors, update };

  return (
    <KeyboardAvoidingView
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: c.surface }]}
    >
      <OnAndroidBack onBack={pressBack} />
      <OnBackground run={saveQuietly} />
      <ScreenHeader
        leading="close"
        onLeading={close}
        title={isEditing ? 'Edit listing' : 'Post a property'}
        subtitle={isEditing ? draftCard(draft).name : 'Saved as you go'}
        isPinned
      />
      <WizardScroll
        key={`${step} ${isRules}`}
        isWho={isWho}
        refusals={refusals}
        onProblems={nameProblems}
        contentContainerStyle={styles.page}
      >
        <WizardHeader
          progress={{ step: stepNumber, total: steps.length, name: stepName(step, draft, isRules) }}
          title={copy.title}
          lead={copy.lead}
          isSmallTitle={step === 'review'}
          headingRef={heading}
        >
          {notes.map((note) => (
            <Text key={note} style={[textStyles.bodySmall, styles.note, { color: c.ink }]}>
              {note}
            </Text>
          ))}
        </WizardHeader>

        <View collapsable={false} style={[sides, styles.cards, isSaving && styles.locked]}>
          <WizardSteps
            {...fields}
            step={step}
            isRules={isRules}
            onAmenities={() => setRulesPage(false)}
            isEditing={isEditing}
            postAgain={copied}
            explainer={explainer}
            referral={referral}
            place={place}
            photos={photos}
            video={video}
            onVideo={setVideo}
            onEdit={(to) => {
              setRulesPage(false);
              goBack(step, to);
            }}
            onClose={close}
          />
          {load.isResumed && step === load.openedAt ? (
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{RESUMED_NOTE}</Text>
          ) : null}
        </View>
      </WizardScroll>

      <WizardFooter
        saveError={saveError}
        firstError={firstError}
        isReview={step === 'review'}
        isEditing={isEditing}
        isSaving={isSaving}
        upload={
          isSaving && videoUpload.percent !== null ? (
            <UploadProgress percent={videoUpload.percent} onCancel={videoUpload.cancel} />
          ) : null
        }
        isWaiting={isLooking}
        onNext={() => next(step)}
        onBack={step === 'basics' ? undefined : pressBack}
      />
      <StartNewDraftSheet
        isVisible={isAskingRestart}
        draft={draft}
        before={beforeAsking}
        photos={photos.photos}
        floorPlans={photos.floorPlans.length}
        token={photos.token}
        onKeep={() => {
          if (asItWas.current) setDraft(asItWas.current);
          setAskingRestart(false);
        }}
        onStart={() => {
          asItWas.current = null; // The old draft goes now, so there is nothing to go back to.
          setAskingRestart(false);
          advance(step);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 40 },
  note: { marginTop: 6 },
  cards: { gap: 12 },
  locked: { pointerEvents: 'none' },
});
