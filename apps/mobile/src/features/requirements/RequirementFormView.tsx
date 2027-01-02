import { useEffect, useState, type ReactNode } from 'react';
import { asksBedroomsFor, asksFurnishingFor } from '@buybuild/utils/listing-form/post-property';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { useUnsavedChangesGuard } from '@/features/account/unsavedChanges';
import { Field } from '@/features/estate/post/fields';
import { RadioList } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { ChipGroup } from './ChipGroup';
import {
  FURNISHING_OPTIONS,
  MAX_PROPERTY_TYPES,
  NOTE_MAX,
  POSSESSION_OPTIONS,
  REQUIREMENT_TYPE_OPTIONS,
  SEARCH_BEDROOM_OPTIONS,
  bandsFor,
  hasDraftChanges,
  intentPatch,
  requirementErrors,
  type Intent,
  type RequirementDraft,
  type RequirementErrors,
  type RequirementPropertyType,
} from './requirementForm';

const INTENTS: readonly { value: Intent; label: string }[] = [
  { value: 'buy', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
];

/** The kinds drawn first, in their order. The rest wait behind "Show all kinds". */
const FIRST_KINDS: readonly RequirementPropertyType[] = [
  'apartment',
  'independent_house',
  'villa',
  'plot',
  'commercial_office',
  'commercial_shop',
];
const FIRST_OPTIONS = FIRST_KINDS.flatMap((kind) => REQUIREMENT_TYPE_OPTIONS.filter((option) => option.value === kind));
const ALL_OPTIONS = [...FIRST_OPTIONS, ...REQUIREMENT_TYPE_OPTIONS.filter((option) => !FIRST_KINDS.includes(option.value))];

const CONTACT: readonly { id: RequirementDraft['contactPreference']; label: string; detail: string }[] = [
  { id: 'in_app', label: 'In the app only', detail: 'Your number stays private' },
  { id: 'share_phone', label: 'Share my number', detail: 'People who respond can call you' },
];

type Update = (patch: Partial<RequirementDraft>) => void;

const toggled = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((each) => each !== value) : [...list, value];

interface Props {
  initial: RequirementDraft;
  /** What a blank form holds, when `initial` is something kept from before: that counts as typed. */
  blank?: RequirementDraft;
  /** Set when changing a requirement: some saved answers cannot be taken away. */
  saved?: MyBuyerRequirement;
  title: string;
  submitLabel: string;
  /** Sends it. A rejection's message is shown above the button. */
  onSubmit: (draft: RequirementDraft) => Promise<void>;
  failure: string;
  isSending: boolean;
  /** Saved, or signed out and on the way to sign-in: leaving asks nothing. */
  canLeaveFreely: boolean;
  /** The answers are on the phone and come back, so leaving loses nothing and asks nothing. */
  isKept?: boolean;
  /** Told of each change, to keep it. */
  onChange?: (draft: RequirementDraft) => void;
  onDiscard?: () => void;
  /** Empties a new form, since leaving it no longer does. */
  onClear?: () => void;
}

/** "What do you want?" (board RequirementForm), and the same form to change one. Every rule is in requirementForm.ts. */
export function RequirementFormView({
  initial,
  blank,
  saved,
  title,
  submitLabel,
  onSubmit,
  failure,
  isSending,
  canLeaveFreely,
  isKept = false,
  onChange,
  onDiscard,
  onClear,
}: Props) {
  const c = useColors();
  // Kept, because the page makes a new `initial` each time it draws.
  const [first] = useState(initial);
  const [draft, setDraft] = useState(first);
  const hasAnswers = hasDraftChanges(draft, blank ?? first);
  useUnsavedChangesGuard({
    isDirty: !canLeaveFreely && !isKept && hasAnswers,
    isSaving: !canLeaveFreely && isSending,
    onDiscard,
  });
  useEffect(() => {
    if (draft !== first) onChange?.(draft);
  }, [draft, first, onChange]);
  const [errors, setErrors] = useState<RequirementErrors>({});
  const asksBedrooms = asksBedroomsFor(draft.propertyTypes);
  // A saved kind that is not among the first six must not be hidden.
  const [isShowingAll, setShowingAll] = useState(() => initial.propertyTypes.some((kind) => !FIRST_KINDS.includes(kind)));
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const fieldInView = useFieldInView(lifted > 0);
  const update: Update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    // A fixed answer stops being flagged at once; a new problem waits for Send.
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as (keyof RequirementDraft)[]) delete next[key];
      return next;
    });
  };

  const send = () => {
    const found = requirementErrors(draft, saved);
    setErrors(found);
    if (Object.keys(found).length === 0) void onSubmit(draft);
  };

  const askToClear = () =>
    Alert.alert('Clear the form?', 'Everything you filled in here is taken out.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: onClear },
    ]);

  // The button stays on screen while the answer it is about may not be, so the reason is said beside it too.
  const problem = Object.values(errors).find(Boolean) ?? failure;
  useAnnounce(problem);

  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingBottom: lifted }]}>
      <ScrollView
        {...fieldInView}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.page}
      >
        <ScreenHeader leading="close" title={title} subtitle="Fill it once. Homes come to you." />
        <View style={styles.form}>
          <Card title="The home">
            <ChipGroup
              legend="Buy or rent"
              role="radio"
              options={INTENTS}
              values={[draft.intent]}
              onToggle={(intent) => {
                if (intent !== draft.intent) update(intentPatch(intent));
              }}
              error={errors.intent}
            />
            <ChipGroup
              legend="Kind of property"
              role="checkbox"
              options={isShowingAll ? ALL_OPTIONS : FIRST_OPTIONS}
              values={draft.propertyTypes}
              onToggle={(kind) => update({ propertyTypes: toggled(draft.propertyTypes, kind) })}
              hint={`Pick up to ${MAX_PROPERTY_TYPES}.`}
              error={errors.propertyTypes}
            />
            {isShowingAll ? null : (
              <View style={styles.showAll}>
                <TextLink label="Show all kinds" onPress={() => setShowingAll(true)} />
              </View>
            )}
            {asksBedrooms ? (
              <ChipGroup
                legend="Bedrooms"
                role="checkbox"
                options={SEARCH_BEDROOM_OPTIONS}
                values={draft.bedrooms}
                onToggle={(bedroom) => update({ bedrooms: toggled(draft.bedrooms, bedroom) })}
              />
            ) : null}
          </Card>

          <Card title="Where">
            <Field label="City" value={draft.city} onChangeText={(city) => update({ city })} error={errors.city} autoCapitalize="words" />
            <Field
              label="Areas you like"
              isOptional
              value={draft.localities}
              onChangeText={(localities) => update({ localities })}
              error={errors.localities}
              autoCapitalize="words"
              hint="Up to 10 areas, with a comma between them."
            />
          </Card>

          <Card title="Budget">
            <ChipGroup
              legend={draft.intent === 'rent' ? 'Rent a month' : 'Total price'}
              role="radio"
              options={bandsFor(draft).map((band) => ({ value: band.id, label: band.label }))}
              values={[draft.budgetBand]}
              onToggle={(budgetBand) => update({ budgetBand })}
              error={errors.budgetBand}
            />
          </Card>

          <Card title="More details" note="Optional">
            <View style={styles.areas}>
              <View style={styles.area}>
                <Field
                  label="Smallest size, sq ft"
                  keyboardType="number-pad"
                  value={draft.areaMin}
                  onChangeText={(areaMin) => update({ areaMin })}
                  error={errors.areaMin}
                />
              </View>
              <View style={styles.area}>
                <Field
                  label="Largest size, sq ft"
                  keyboardType="number-pad"
                  value={draft.areaMax}
                  onChangeText={(areaMax) => update({ areaMax })}
                  error={errors.areaMax}
                />
              </View>
            </View>
            {asksFurnishingFor(draft.propertyTypes) ? (
              <ChipGroup
                legend="Furnishing"
                role="checkbox"
                options={FURNISHING_OPTIONS}
                values={draft.furnishing}
                onToggle={(value) => update({ furnishing: toggled(draft.furnishing, value) })}
              />
            ) : null}
            {draft.intent === 'buy' ? (
              <ChipGroup
                legend="Ready when"
                role="radio"
                options={POSSESSION_OPTIONS}
                values={[draft.possession]}
                onToggle={(possession) => update({ possession: draft.possession === possession ? '' : possession })}
              />
            ) : null}
            <Field
              label="Anything else"
              multiline
              multilineHeight={104}
              maxLength={NOTE_MAX}
              value={draft.note}
              onChangeText={(note) => update({ note })}
              error={errors.note}
              hint="Phone numbers, emails and links are taken out."
            />
          </Card>

          <Card title="How should they reach you?">
            <RadioList
              question="How should they reach you?"
              options={CONTACT}
              selected={draft.contactPreference}
              onSelect={(contactPreference) => update({ contactPreference })}
              isRuled
            />
          </Card>
          {onClear && hasAnswers ? (
            <View style={styles.clear}>
              <TextLink label="Clear the form" variant="low" isDisabled={isSending} onPress={askToClear} />
            </View>
          ) : null}
        </View>
      </ScrollView>
      <StatusBarCover />

      <StickyAction isLifted={lifted > 0}>
        <View style={styles.send}>
          {problem ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button label={isSending ? 'Sending…' : submitLabel} isLoading={isSending} onPress={send} />
        </View>
      </StickyAction>
    </View>
  );
}

/** One group of questions. */
function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <SectionTitle title={title} note={note} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  form: { paddingHorizontal: pageEdge, paddingTop: 12, gap: 12 },
  card: { padding: 14, gap: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  // The link's own height is room enough.
  showAll: { marginVertical: -12, alignItems: 'flex-start' },
  clear: { alignItems: 'center' },
  areas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Side by side, and one under the other when large text leaves no room.
  area: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  send: { gap: 12 },
});
