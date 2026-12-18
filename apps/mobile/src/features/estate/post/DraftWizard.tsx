import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibilityInfo, Alert, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import type { Listing } from '@buybuild/contracts/types';
import { postedHealth } from '@buybuild/utils/listing-form/post-health';
import { EMPTY_DRAFT, postSteps, stepSummary, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ownerRoleProblem } from '@/features/professional/applicationState';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import {
  deleteListing,
  getOwnListing,
  listMyListings,
  publishListingDraft,
  startListingDraft,
  updateListing,
  uploadListingVideo,
} from '../estate.client';
import {
  DRAFT_STEPS,
  errorsFor,
  nextStep,
  pickDraft,
  previousStep,
  resumeStep,
  saveDraft,
  savePlan,
  type DraftStep,
  type WizardStep,
} from './draftFlow';
import { PostDone } from './PostDone';
import { publishDraft, sendVideo, type PickedVideo, type PublishApi } from './publishFlow';
import { useDraftPhotos } from './useDraftPhotos';
import { usePincodeLookup } from './usePincodeLookup';
import { AmenitiesStep } from './steps/AmenitiesStep';
import { postingFailureMessage } from './postingErrors';
import { BasicsFields } from './steps/BasicsStep';
import { LocationFields } from './steps/LocationStep';
import { DetailsStep } from './steps/DetailsStep';
import { PhotosStep } from './steps/PhotosStep';
import { PricingStep } from './steps/PricingStep';
import { ReviewStep } from './steps/ReviewStep';
import { ListingDocuments } from './steps/review/ListingDocuments';
import { ListingPreview } from './steps/review/ListingPreview';

const API: PublishApi = {
  start: startListingDraft,
  update: updateListing,
  remove: deleteListing,
  publish: publishListingDraft,
  listMine: listMyListings,
  uploadVideo: uploadListingVideo,
};

/** The website's step titles and leads, so the two read the same. */
const STEP_COPY: Record<DraftStep, { title: string; lead: string }> = {
  basics: { title: 'What are you listing?', lead: 'Who you are, rent or sale, and what kind of property it is.' },
  location: { title: 'Where is it?', lead: 'Buyers search by area. Your exact address is never shown.' },
  details: { title: 'Property profile', lead: 'The details buyers compare first.' },
  pricing: { title: 'Price and terms', lead: 'What it costs, and the terms that come with it.' },
  photos: { title: 'Photos and a title', lead: 'Clear photos and a plain title get far more enquiries.' },
  amenities: { title: 'Amenities and rules', lead: 'What comes with it, and your rules.' },
  review: { title: 'Review and post', lead: 'When people can visit, your papers, then one last look before posting.' },
};

type Load = { state: 'loading' } | { state: 'failed'; message: string } | { state: 'ready'; isResumed: boolean; isMissing: boolean };
/** The draft asked for (or else the account's newest) as the form holds it, or null to start a new one; missing when the one asked for is gone. */
async function loadSavedDraft(wantedId?: string): Promise<{ saved: OwnerListingDraft | null; isMissing: boolean }> {
  const id = pickDraft(await listMyListings(), wantedId);
  const owned = id ? await getOwnListing(id) : null;
  // Posted in the meantime (here or elsewhere): start a new one instead.
  const saved = owned?.status === 'draft' ? fromOwnedListing(owned) : null;
  return { saved, isMissing: Boolean(wantedId) && saved?.serverId !== wantedId };
}

/** The listing once posted, and whether its video still has to go up. */
interface Posted {
  listing: Listing;
  failedVideo: PickedVideo | null;
  isRetrying: boolean;
}

interface DraftWizardProps {
  /** A draft opened from My listings; otherwise the account's newest draft is carried on. */
  draftId?: string;
  /** The signed-in number: the review's second number may not be the same one. */
  accountPhone?: string;
}

/**
 * Post a property on a server draft: the shared form's seven steps for every
 * kind, saved to the account as they are left and carried on from any device,
 * then posted from the review, with a picked video sent after (as the website does).
 */
export function DraftWizard({ draftId, accountPhone }: DraftWizardProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user } = useSession();
  // A registered agent or builder cannot post as Owner; known here so it is said before a save, not after.
  const application = useMyAgentApplication(user?.id ?? null);
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [draft, setDraft] = useState<OwnerListingDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState<WizardStep>('basics');
  const [showErrors, setShowErrors] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Photos go to the draft as they are picked; Next waits for them, with the reason shown until they are up.
  const photos = useDraftPhotos(draft.serverId);
  const [isHoldShown, setHoldShown] = useState(false);
  // Kept on the phone until the listing is posted; then it goes up, as on the website.
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [posted, setPosted] = useState<Posted | null>(null);
  // Set before the first await, so a second tap before the re-render cannot start a second draft.
  const inFlight = useRef(false);
  const heading = useRef<Text>(null);

  const update = useCallback((patch: Partial<OwnerListingDraft>) => setDraft((current) => ({ ...current, ...patch })), []);

  const [attempt, setAttempt] = useState(0);

  // The account's newest draft, read from the server: the same one the website carries on.
  useEffect(() => {
    let isCurrent = true;
    loadSavedDraft(draftId)
      .then(({ saved, isMissing }) => {
        if (!isCurrent) return;
        setDraft(saved ?? EMPTY_DRAFT);
        setStep(saved ? resumeStep(saved, accountPhone) : 'basics');
        setLoad({ state: 'ready', isResumed: saved !== null, isMissing });
      })
      .catch((cause: unknown) => {
        if (isCurrent) setLoad({ state: 'failed', message: cause instanceof Error ? cause.message : 'Could not load your saved listing.' });
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt, draftId, accountPhone]);

  const place = usePincodeLookup(draft.pincode, step === 'location', update);

  // A new step moves the screen reader to its heading, as the website moves focus.
  useEffect(() => {
    const node = heading.current ? findNodeHandle(heading.current) : null;
    if (load.state === 'ready' && node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [step, load.state]);

  const retry = () => {
    setLoad({ state: 'loading' });
    setAttempt((count) => count + 1);
  };

  if (load.state === 'loading') {
    return (
      <View style={[styles.screen, styles.page, { backgroundColor: c.page }]}>
        <LoadingSkeleton label="Looking for your saved listing" variant="row" count={3} />
      </View>
    );
  }
  if (load.state === 'failed') {
    return (
      <ScrollView contentContainerStyle={styles.fill} style={{ backgroundColor: c.page }}>
        <ScreenState kind="error" title="Could not load your listing" message={load.message} action={{ label: 'Try again', onPress: retry }} />
      </ScrollView>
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

  const save = async (to: DraftStep, from: DraftStep) => {
    if (inFlight.current) return;
    inFlight.current = true;
    // The step is locked while it saves, so nothing typed now is left out of the save.
    Keyboard.dismiss();
    setSaving(true);
    setSaveError('');
    try {
      // The id is kept as soon as the draft starts, so a failed save retried does not start another.
      const onStarted = keepStarted(savePlan(draft).kind === 'restart');
      keepIds(await saveDraft(draft, API, onStarted, from));
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      setShowErrors(false);
      setHoldShown(false);
      setStep(to);
    } catch (cause) {
      const message = postingFailureMessage(cause, 'Could not save your answers. Try again.');
      setSaveError(message);
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  // The review's answers are saved, the draft posted, then the video sent. A refused post keeps the draft.
  const post = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setSaveError('');
    try {
      const result = await publishDraft(draft, video, API, keepStarted(savePlan(draft).kind === 'restart'));
      keepIds(result.saved);
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      if (result.kind === 'failed') {
        setSaveError(result.message);
        AccessibilityInfo.announceForAccessibility(result.message);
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
    const still = await sendVideo(listing.id, failedVideo, API);
    inFlight.current = false;
    setPosted({ listing, failedVideo: still, isRetrying: false });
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
    const notOwner = from === 'basics' ? ownerRoleProblem(draft.role, application.data) : null;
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
    if (savePlan(draft).kind !== 'restart') return go();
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
    const canSave = Object.keys(errorsFor(from, draft, accountPhone)).length === 0 && savePlan(draft).kind === 'patch';
    if (canSave) return void save(to, from);
    setHoldShown(false);
    setStep(to);
  };

  if (step === 'done' && posted) {
    return (
      <PostDone
        headingRef={heading}
        listing={posted.listing}
        health={postedHealth(draft, photos.photos.filter((photo) => photo.status === 'uploaded').length)}
        isVideoFailed={posted.failedVideo !== null}
        isRetrying={posted.isRetrying}
        onRetry={() => void retryVideo()}
      />
    );
  }
  // 'done' is reached only by posting; anything else is the review again.
  if (step === 'done') return null;

  const errors = showErrors ? errorsFor(step, draft, accountPhone) : {};
  const isLooking = place.isLooking;
  const steps = postSteps(draft);
  const stepNumber = steps.indexOf(step) + 1;
  const copy = STEP_COPY[step];
  const back = previousStep(step);
  // Said until every photo is up; it goes by itself after a Retry or a Remove.
  const firstError = Object.values(errors)[0] ?? (isHoldShown && (step === 'photos' || step === 'review') ? photos.hold : '');
  const openedAt = load.isResumed ? resumeStep(draft, accountPhone) : 'basics';
  const gone = load.isMissing ? `That draft was already posted or removed${load.isResumed ? ', so your newest draft is open instead' : ''}.` : '';
  const loadNote = gone || (load.isResumed ? 'Carrying on with the draft saved to your account.' : '');

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: c.page }]}>
      {/* Keyed by step, so each step opens at its top rather than where the last one was scrolled to. */}
      <ScrollView key={step} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <View style={styles.progress} accessible accessibilityRole="progressbar"
          accessibilityLabel={`Step ${stepNumber} of ${steps.length}`}
          accessibilityValue={{ min: 1, max: steps.length, now: stepNumber }}
        >
          <Text style={[textStyles.footnote, { color: c.muted }]}>
            {stepNumber} of {steps.length}
          </Text>
          <View style={styles.bars}>
            {steps.map((each, i) => (
              <View key={each} style={[styles.bar, { backgroundColor: i < stepNumber ? c.action : c.border }]} />
            ))}
          </View>
        </View>
        <View style={styles.heading}>
          <Text ref={heading} style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
            {copy.title}
          </Text>
          <Text style={[textStyles.subheadline, { color: c.muted }]}>{copy.lead}</Text>
        </View>
        {loadNote && step === openedAt ? <Text style={[textStyles.footnote, { color: c.muted }]}>{loadNote}</Text> : null}

        <View style={[styles.body, isSaving && styles.locked]}>
          {step === 'basics' ? <BasicsFields draft={draft} errors={errors} update={update} /> : null}
          {step === 'details' ? <DetailsStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'pricing' ? <PricingStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'photos' ? <PhotosStep draft={draft} errors={errors} update={update} photos={photos} video={video} onVideo={setVideo} /> : null}
          {step === 'amenities' ? <AmenitiesStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'review' ? (
            <>
              <ReviewStep
                draft={draft}
                errors={errors}
                update={update}
                earlier={DRAFT_STEPS.filter((each) => each !== 'review').map((each) => ({
                  step: each,
                  title: STEP_COPY[each].title,
                  summary: stepSummary(each, draft),
                }))}
                onEdit={(to) => goBack('review', to)}
              />
              {/* An agent's or builder's draft already exists here, so the owner's letter can go up before posting. */}
              {draft.serverId && (draft.role === 'agent' || draft.role === 'builder') ? <ListingDocuments listingId={draft.serverId} /> : null}
              <ListingPreview draft={draft} photos={photos.photos} token={photos.token} />
            </>
          ) : null}
          {step === 'location' ? <LocationFields draft={draft} errors={errors} update={update} isLooking={isLooking} localities={place.localities} failure={place.failure} onRetry={place.onRetry} /> : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.page, paddingBottom: Math.max(insets.bottom, 16) }]}>
        {saveError ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {saveError}
          </Text>
        ) : null}
        {/* A long step's first problem may be scrolled out of sight; it is said here too (announced already by Next). */}
        {firstError && !saveError ? <Text style={[textStyles.subheadline, { color: c.error }]}>{firstError}</Text> : null}
        <View style={styles.buttons}>
          {back ? (
            <View style={styles.grow}>
              <Button label="Back" variant="secondary" onPress={() => goBack(step, back)} disabled={isSaving} />
            </View>
          ) : null}
          <View style={styles.main}>
            <Button
              label={saveError ? 'Try again' : step === 'review' ? 'Post listing' : 'Save and continue'}
              onPress={() => next(step)}
              isLoading={isSaving}
              // Until the pincode is checked there is no city yet, and Next would wrongly say it is unknown.
              disabled={isSaving || (step === 'location' && isLooking)}
              accessibilityHint={step === 'location' && isLooking ? 'Waiting while the pincode is checked' : undefined}
            />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flexGrow: 1 },
  page: { padding: 16, gap: 20, paddingBottom: 32 },
  progress: { gap: 6 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  heading: { gap: 4 },
  body: { gap: 20 },
  locked: { pointerEvents: 'none' },
  grow: { flex: 1 },
  main: { flex: 2 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  buttons: { flexDirection: 'row', gap: 10 },
});
