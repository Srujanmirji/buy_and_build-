import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibilityInfo, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { categoryPatch, hasLaterAnswers, purposePatch, rolePatch, typePatch } from '@buybuild/utils/listing-form/post-basics';
import { fromOwnedListing } from '@buybuild/utils/listing-form/post-draft';
import {
  CATEGORIES,
  EMPTY_DRAFT,
  LOCATED_IN_OPTIONS,
  MANDATE_OPTIONS,
  OCCUPANCY_OPTIONS,
  ROLE_OPTIONS,
  SUBTYPE_OPTIONS,
  TRANSACTION_OPTIONS,
  asksOccupancy,
  postSteps,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusPill } from '@/features/ui/StatusPill';
import { TextField } from '@/features/ui/TextField';
import { ApiError } from '@/lib/api';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { deleteListing, getOwnListing, listMyListings, lookupPincode, startListingDraft, updateListing } from '../estate.client';
import {
  errorsFor,
  isFullPincode,
  nextStep,
  pickDraft,
  pincodePatch,
  resumeStep,
  saveDraft,
  savePlan,
  type DraftApi,
  type DraftStep,
  type WizardStep,
} from './draftFlow';

const API: DraftApi = { start: startListingDraft, update: updateListing, remove: deleteListing };

/** The website's step titles and leads, so the two read the same. */
const STEP_COPY: Record<DraftStep, { title: string; lead: string }> = {
  basics: { title: 'What are you listing?', lead: 'Who you are, rent or sale, and what kind of property it is.' },
  location: { title: 'Where is it?', lead: 'Buyers search by area. Your exact address is never shown.' },
};

const PURPOSE_OPTIONS = [
  { value: 'rent', label: 'Rent it out' },
  { value: 'sale', label: 'Sell it' },
] as const;

/** Suggested localities shown at once; the field still takes any name. */
const LOCALITY_SUGGESTIONS = 8;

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
 * Post a property on a server draft (mobile posting M1): the shared form's
 * first two steps, saved to the account as they are left, and carried on from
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

  const save = async (from: DraftStep) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setSaveError('');
    try {
      // The id is kept as soon as the draft starts, so a failed save retried does not start another.
      keepIds(await saveDraft(draft, API, keepIds));
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      setShowErrors(false);
      setStep(nextStep(from));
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
    if (savePlan(draft).kind !== 'restart') return void save(from);
    // Purpose and who is posting are fixed on a draft: changing them replaces it, photos and all.
    Alert.alert(
      'Start a new draft?',
      'Changing rent or sale, or who is posting, replaces your saved draft. Anything saved on it, photos included, is deleted.',
      [
        { text: 'Keep it as it was', style: 'cancel' },
        { text: 'Start a new draft', style: 'destructive', onPress: () => void save(from) },
      ],
    );
  };

  if (step === 'done') {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
        <StatusPill label="Draft saved" tone="success" />
        <Text ref={heading} style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
          Your draft is saved
        </Text>
        <Text style={[textStyles.body, { color: c.ink }]}>
          What you are listing and where it is are saved to your account. The rest of the steps (details, price, photos,
          amenities and review) are coming to the app soon. Until then you can finish it on the website, where it is waiting.
        </Text>
        <Text style={[textStyles.footnote, { color: c.muted }]}>It shows as a draft in My listings. Nobody else can see it.</Text>
        <View style={styles.actions}>
          <Button label="Done" onPress={() => router.back()} />
          <Button label="Change my answers" variant="secondary" onPress={() => setStep('location')} />
        </View>
      </ScrollView>
    );
  }

  const errors = showErrors ? errorsFor(step, draft) : {};
  // An answer for this pincode, or none yet while it is being looked up.
  const answer = lookup?.pincode === pincode ? lookup : null;
  const isLooking = isFullPincode(pincode) && answer === null;
  const steps = postSteps(draft);
  const stepNumber = steps.indexOf(step) + 1;
  const copy = STEP_COPY[step];

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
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

        {step === 'basics' ? <BasicsFields draft={draft} errors={errors} update={update} /> : null}
        {step === 'location' ? <LocationFields draft={draft} errors={errors} update={update} isLooking={isLooking} localities={answer?.localities ?? NO_LOCALITIES} failure={answer?.failure ?? ''} onRetry={answer?.canRetry ? () => setLookupAttempt((count) => count + 1) : undefined} /> : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.page, paddingBottom: Math.max(insets.bottom, 16) }]}>
        {saveError ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          {step !== 'basics' ? (
            <View style={styles.grow}>
              <Button label="Back" variant="secondary" onPress={() => setStep('basics')} disabled={isSaving} />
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

interface FieldsProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

function BasicsFields({ draft, errors, update }: FieldsProps) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0];
  const subtype = SUBTYPE_OPTIONS[draft.propertyType];
  // A change that reshapes the later steps waits until the poster confirms it, as on the website.
  const change = (patch: Partial<OwnerListingDraft>) => {
    if (!hasLaterAnswers(draft)) return update(patch);
    Alert.alert('Change this answer?', 'Some of the details you have already filled in may need answering again.', [
      { text: 'Keep it as it was', style: 'cancel' },
      { text: 'Change it', onPress: () => update(patch) },
    ]);
  };
  return (
    <>
      <ChoiceGroup legend="I am" options={ROLE_OPTIONS} value={draft.role} onChange={(role) => update(rolePatch(role))} error={errors.role} />
      {draft.role === 'agent' ? (
        <ChoiceGroup
          legend="How you are listing it"
          options={MANDATE_OPTIONS}
          value={draft.agentMandate}
          onChange={(agentMandate) => update({ agentMandate })}
          error={errors.agentMandate}
        />
      ) : null}
      {draft.role === 'agent' || draft.role === 'builder' ? (
        <Note>Listings from agents and builders go live once our team approves them, usually within a working day.</Note>
      ) : null}
      <ChoiceGroup legend="You want to" options={PURPOSE_OPTIONS} value={draft.purpose} onChange={(purpose) => change(purposePatch(draft, purpose))} />
      <ChoiceGroup
        legend="Property type"
        options={CATEGORIES.map((option) => ({ value: option.id, label: option.label }))}
        value={draft.category}
        onChange={(next) => change(categoryPatch(draft, next))}
      />
      {draft.category === 'pg' || !category ? null : (
        <ChoiceGroup
          legend={`What kind of ${category.label.toLowerCase()} property`}
          options={category.types}
          value={draft.propertyType}
          onChange={(propertyType) => update(typePatch(propertyType))}
          error={errors.propertyType}
        />
      )}
      {subtype ? (
        <ChoiceGroup
          legend={subtype.legend}
          options={subtype.options}
          value={draft.propertySubtype}
          onChange={(propertySubtype) => update({ propertySubtype })}
          error={errors.propertySubtype}
          isOptional={draft.category !== 'commercial'}
        />
      ) : null}
      {draft.propertyType === 'commercial_shop' ? (
        <ChoiceGroup legend="Your shop is located inside" options={LOCATED_IN_OPTIONS} value={draft.locatedIn} onChange={(locatedIn) => update({ locatedIn })} isOptional />
      ) : null}
      {draft.purpose === 'sale' ? (
        <ChoiceGroup
          legend="New or resale?"
          options={TRANSACTION_OPTIONS}
          value={draft.transactionType}
          onChange={(transactionType) => update({ transactionType })}
          isOptional
        />
      ) : null}
      {asksOccupancy(draft) ? (
        <ChoiceGroup legend="You are renting out" options={OCCUPANCY_OPTIONS} value={draft.occupancy} onChange={(occupancy) => update({ occupancy })} isOptional />
      ) : null}
    </>
  );
}

interface LocationProps extends FieldsProps {
  isLooking: boolean;
  localities: readonly string[];
  failure: string;
  onRetry?: () => void;
}

function LocationFields({ draft, errors, update, isLooking, localities, failure, onRetry }: LocationProps) {
  const c = useColors();
  const typed = draft.locality.trim().toLowerCase();
  const suggestions = localities.filter((name) => name.toLowerCase() !== typed && name.toLowerCase().includes(typed)).slice(0, LOCALITY_SUGGESTIONS);
  const pincodeHint =
    isLooking ? 'Finding your area…' : draft.city ? `${draft.city}, ${draft.state}` : 'We fill in the city and state from it.';

  return (
    <>
      <View style={styles.field}>
        <TextField
          label="Pincode"
          value={draft.pincode}
          onChangeText={(text) => update(pincodePatch(text))}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          textContentType="postalCode"
          autoComplete="postal-code"
          hint={pincodeHint}
          accessibilityLiveRegion="polite"
        />
        <FieldError message={failure || errors.pincode} />
        {onRetry ? <Button label="Check again" variant="secondary" onPress={onRetry} /> : null}
      </View>
      <View style={styles.field}>
        <TextField
          label="Locality"
          value={draft.locality}
          onChangeText={(locality) => update({ locality })}
          placeholder="e.g. Vidyanagar"
          maxLength={160}
          hint="Shown on the listing. Your exact address is never shown."
        />
        <FieldError message={errors.locality} />
        {suggestions.length > 0 ? (
          <View style={styles.wrap} accessibilityLabel={`Areas in ${draft.pincode}`}>
            {suggestions.map((name) => (
              <Pressable
                key={name}
                onPress={() => update({ locality: name })}
                accessibilityRole="button"
                accessibilityLabel={`Use ${name}`}
                style={({ pressed }) => [styles.option, { borderColor: c.border, backgroundColor: c.surface }, pressed && styles.pressed]}
              >
                <Text style={[textStyles.subheadline, { color: c.ink }]}>{name}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </>
  );
}

interface ChoiceGroupProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
  error?: string;
  isOptional?: boolean;
}

/** One question, its answers as radio buttons a screen reader reads as one group. */
function ChoiceGroup<T extends string>({ legend, options, value, onChange, error, isOptional = false }: ChoiceGroupProps<T>) {
  const c = useColors();
  return (
    <View style={styles.group}>
      <Text style={[textStyles.headline, { color: c.ink }]}>
        {legend}
        {isOptional ? <Text style={[textStyles.footnote, { color: c.muted }]}> (optional)</Text> : null}
      </Text>
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={legend}>
        {options.map((option) => {
          const isOn = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ selected: isOn, checked: isOn }}
              style={({ pressed }) => [
                styles.option,
                { borderColor: isOn ? c.action : error ? c.error : c.border, backgroundColor: isOn ? c.action : c.surface },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[textStyles.subheadline, { color: isOn ? c.onAction : c.ink }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <FieldError message={error} />
    </View>
  );
}

function FieldError({ message }: { message?: string }) {
  const c = useColors();
  if (!message) return null;
  return (
    <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}

function Note({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[textStyles.footnote, { color: c.muted }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flexGrow: 1 },
  page: { padding: 16, gap: 20, paddingBottom: 32 },
  progress: { gap: 6 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  heading: { gap: 4 },
  group: { gap: 10 },
  field: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: minTouch,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  actions: { gap: 12 },
  grow: { flex: 1 },
  main: { flex: 2 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  buttons: { flexDirection: 'row', gap: 10 },
});
