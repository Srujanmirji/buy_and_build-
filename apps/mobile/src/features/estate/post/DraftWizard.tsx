import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibilityInfo, Alert, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT, postSteps, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { deleteListing, getOwnListing, listMyListings, lookupPincode, startListingDraft, updateListing } from '../estate.client';
import {
  errorsFor,
  isFullPincode,
  LAST_STEP,
  nextStep,
  pickDraft,
  previousStep,
  resumeStep,
  saveDraft,
  savePlan,
  type DraftApi,
  type DraftStep,
  type WizardStep,
} from './draftFlow';
import { DraftDone } from './DraftDone';
import { useDraftPhotos } from './useDraftPhotos';
import { AmenitiesStep } from './steps/AmenitiesStep';
import { BasicsFields } from './steps/BasicsStep';
import { LocationFields } from './steps/LocationStep';
import { DetailsStep } from './steps/DetailsStep';
import { PhotosStep } from './steps/PhotosStep';
import { PricingStep } from './steps/PricingStep';

const API: DraftApi = { start: startListingDraft, update: updateListing, remove: deleteListing };

/** The website's step titles and leads, so the two read the same. */
const STEP_COPY: Record<DraftStep, { title: string; lead: string }> = {
  basics: { title: 'What are you listing?', lead: 'Who you are, rent or sale, and what kind of property it is.' },
  location: { title: 'Where is it?', lead: 'Buyers search by area. Your exact address is never shown.' },
  details: { title: 'Property profile', lead: 'The details buyers compare first.' },
  pricing: { title: 'Price and terms', lead: 'What it costs, and the terms that come with it.' },
  photos: { title: 'Photos and a title', lead: 'Clear photos and a plain title get far more enquiries.' },
  amenities: { title: 'Amenities and rules', lead: 'What comes with it, and your rules.' },
};

type Load = { state: 'loading' } | { state: 'failed'; message: string } | { state: 'ready'; isResumed: boolean };
/** What the server said about one pincode: its areas, or why it could not say. */
interface Lookup {
  pincode: string;
  localities: readonly string[];
  failure: string;
  /** The server could not be reached, so asking again may work; an unknown pincode stays unknown. */
  canRetry: boolean;
}

const NO_LOCALITIES: readonly string[] = [];

/** The account's newest draft as the form holds it, or null to start a new one. */
async function loadSavedDraft(): Promise<OwnerListingDraft | null> {
  const id = pickDraft(await listMyListings());
  if (!id) return null;
  const owned = await getOwnListing(id);
  // Posted in the meantime (here or elsewhere): start a new one instead.
  return owned.status === 'draft' ? fromOwnedListing(owned) : null;
}

/**
 * Post a property on a server draft (mobile posting M1 to M4): the shared
 * form's steps up to amenities for every kind, saved to the account as they are left, and carried on from
 * the account's newest draft on any device. Not yet the live route: M5 swaps
 * it in for PostWizard once every step is here.
 */
export function DraftWizard() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [draft, setDraft] = useState<OwnerListingDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState<WizardStep>('basics');
  const [showErrors, setShowErrors] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookupAttempt, setLookupAttempt] = useState(0);
  // Photos go to the draft as they are picked; Next waits for them, with the reason shown until they are up.
  const photos = useDraftPhotos(draft.serverId);
  const [isHoldShown, setHoldShown] = useState(false);
  // Set before the first await, so a second tap before the re-render cannot start a second draft.
  const inFlight = useRef(false);
  const heading = useRef<Text>(null);

  const update = useCallback((patch: Partial<OwnerListingDraft>) => setDraft((current) => ({ ...current, ...patch })), []);

  const [attempt, setAttempt] = useState(0);

  // The account's newest draft, read from the server: the same one the website carries on.
  useEffect(() => {
    let isCurrent = true;
    loadSavedDraft()
      .then((saved) => {
        if (!isCurrent) return;
        setDraft(saved ?? EMPTY_DRAFT);
        setStep(saved ? resumeStep(saved) : 'basics');
        setLoad({ state: 'ready', isResumed: saved !== null });
      })
      .catch((cause: unknown) => {
        if (isCurrent) setLoad({ state: 'failed', message: cause instanceof Error ? cause.message : 'Could not load your saved listing.' });
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  // City and state come from the pincode, so the city is spelled the way buyers search it.
  const pincode = draft.pincode;
  useEffect(() => {
    if (step !== 'location' || !isFullPincode(pincode)) return;
    let isCurrent = true;
    lookupPincode(pincode)
      .then((place) => {
        if (!isCurrent) return;
        update({ city: place.district, state: place.state });
        setLookup({ pincode, localities: place.localities, failure: '', canRetry: false });
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        update({ city: '', state: '' });
        const isUnknown = cause instanceof ApiError && cause.status >= 400 && cause.status < 500;
        setLookup({
          pincode,
          localities: NO_LOCALITIES,
          failure: cause instanceof Error ? cause.message : 'Could not check that pincode.',
          canRetry: !isUnknown,
        });
      });
    return () => {
      isCurrent = false;
    };
  }, [pincode, step, update, lookupAttempt]);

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

  const save = async (to: WizardStep, from: DraftStep) => {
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
      const message = cause instanceof Error ? cause.message : 'Could not save your answers. Try again.';
      setSaveError(message);
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const next = (from: DraftStep) => {
    if (inFlight.current) return;
    const errors = Object.values(errorsFor(from, draft));
    if (errors.length > 0) {
      setShowErrors(true);
      AccessibilityInfo.announceForAccessibility(errors[0] ?? '');
      return;
    }
    if (from === 'photos' && photos.hold) {
      setHoldShown(true);
      AccessibilityInfo.announceForAccessibility(photos.hold);
      return;
    }
    const to = nextStep(from);
    if (savePlan(draft).kind !== 'restart') return void save(to, from);
    // Purpose and who is posting are fixed on a draft: changing them replaces it, photos and all.
    Alert.alert(
      'Start a new draft?',
      'Changing rent or sale, or who is posting, replaces your saved draft. Anything saved on it, photos included, is deleted.',
      [
        { text: 'Keep it as it was', style: 'cancel' },
        { text: 'Start a new draft', style: 'destructive', onPress: () => void save(to, from) },
      ],
    );
  };

  // Back saves the step too when its answers are complete; unfinished ones wait for Next, as before.
  const goBack = (from: DraftStep, to: DraftStep) => {
    if (inFlight.current) return;
    const canSave = Object.keys(errorsFor(from, draft)).length === 0 && savePlan(draft).kind === 'patch';
    if (canSave) return void save(to, from);
    setHoldShown(false);
    setStep(to);
  };

  if (step === 'done') return <DraftDone headingRef={heading} onChange={() => setStep(LAST_STEP)} />;

  const errors = showErrors ? errorsFor(step, draft) : {};
  // An answer for this pincode, or none yet while it is being looked up.
  const answer = lookup?.pincode === pincode ? lookup : null;
  const isLooking = isFullPincode(pincode) && answer === null;
  const steps = postSteps(draft);
  const stepNumber = steps.indexOf(step) + 1;
  const copy = STEP_COPY[step];
  const back = previousStep(step);
  // Said until every photo is up; it goes by itself after a Retry or a Remove.
  const firstError = Object.values(errors)[0] ?? (isHoldShown && step === 'photos' ? photos.hold : '');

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
        {load.isResumed && step === resumeStep(draft) ? (
          <Text style={[textStyles.footnote, { color: c.muted }]}>Carrying on with the draft saved to your account.</Text>
        ) : null}

        <View style={[styles.body, isSaving && styles.locked]}>
          {step === 'basics' ? <BasicsFields draft={draft} errors={errors} update={update} /> : null}
          {step === 'details' ? <DetailsStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'pricing' ? <PricingStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'photos' ? <PhotosStep draft={draft} errors={errors} update={update} photos={photos} /> : null}
          {step === 'amenities' ? <AmenitiesStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'location' ? <LocationFields draft={draft} errors={errors} update={update} isLooking={isLooking} localities={answer?.localities ?? NO_LOCALITIES} failure={answer?.failure ?? ''} onRetry={answer?.canRetry ? () => setLookupAttempt((count) => count + 1) : undefined} /> : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.page, paddingBottom: Math.max(insets.bottom, 16) }]}>
        {saveError ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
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
              label={saveError ? 'Try again' : 'Save and continue'}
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
