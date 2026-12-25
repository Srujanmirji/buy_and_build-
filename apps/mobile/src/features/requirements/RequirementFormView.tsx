import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { useUnsavedChangesGuard } from '@/features/account/unsavedChanges';
import { Field, FieldError } from '@/features/estate/post/fields';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { RadioRow } from '@/features/ui/RadioRow';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { Segmented } from '@/features/ui/Segmented';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { BedroomTrack } from './BedroomTrack';
import { DetailsSheet, detailsSummary } from './DetailsSheet';
import {
  NOTE_MAX,
  REQUIREMENT_TYPE_OPTIONS,
  bandsFor,
  hasDraftChanges,
  intentPatch,
  requirementErrors,
  type Intent,
  type RequirementDraft,
  type RequirementErrors,
  type RequirementPropertyType,
} from './requirementForm';
import { KindTiles } from './KindTiles';
import { budgetBarWords } from './requirementDisplay';

const INTENTS: readonly { id: Intent; label: string }[] = [
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
];

/** The kinds drawn first, in their order. The rest wait behind "Show all kinds". */
const FIRST_KINDS: readonly RequirementPropertyType[] = [
  'apartment',
  'villa',
  'plot',
  'independent_house',
  'commercial_office',
  'commercial_shop',
];
const FIRST_OPTIONS = FIRST_KINDS.flatMap((kind) => REQUIREMENT_TYPE_OPTIONS.filter((option) => option.value === kind));
const ALL_OPTIONS = [...FIRST_OPTIONS, ...REQUIREMENT_TYPE_OPTIONS.filter((option) => !FIRST_KINDS.includes(option.value))];

const CONTACT: readonly { value: RequirementDraft['contactPreference']; label: string; detail: string }[] = [
  { value: 'in_app', label: 'Keep my number private', detail: 'They answer you in the app' },
  { value: 'share_phone', label: 'Share my number with responders', detail: 'They can call you' },
];

type Update = (patch: Partial<RequirementDraft>) => void;

const toggled = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((each) => each !== value) : [...list, value];

interface Props {
  initial: RequirementDraft;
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
}

/** "Post what you are looking for", and the same form to change one. Every rule is in requirementForm.ts. */
export function RequirementFormView({ initial, saved, title, submitLabel, onSubmit, failure, isSending, canLeaveFreely }: Props) {
  const c = useColors();
  // Kept, because the page makes a new `initial` each time it draws.
  const [first] = useState(initial);
  const [draft, setDraft] = useState(first);
  useUnsavedChangesGuard({
    isDirty: !canLeaveFreely && hasDraftChanges(draft, first),
    isSaving: !canLeaveFreely && isSending,
  });
  const [errors, setErrors] = useState<RequirementErrors>({});
  // A saved kind that is not among the first six must not be hidden.
  const [isShowingAll, setShowingAll] = useState(() => initial.propertyTypes.some((kind) => !FIRST_KINDS.includes(kind)));
  const [isAddingDetails, setAddingDetails] = useState(false);
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  // The details sheet has its own fields, which this page must not chase.
  const fieldInView = useFieldInView(lifted > 0 && !isAddingDetails);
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
    else if (found.areaMin || found.areaMax) setAddingDetails(true);
  };

  // The button stays on screen while the answer it is about may not be, so the reason is said beside it too.
  const problem = Object.values(errors).find(Boolean) ?? failure;

  return (
    <View style={[styles.screen, { backgroundColor: c.page, paddingBottom: lifted }]}>
      <ScrollView
        {...fieldInView}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.page}
      >
        <ScreenHeader tone="properties" leading="back" title={title} subtitle="Describe the home once. Agents, builders and owners come to you.">
          <Segmented<Intent | ''>
            options={INTENTS}
            selected={draft.intent}
            onSelect={(intent) => {
              if (intent !== '' && intent !== draft.intent) update(intentPatch(intent));
            }}
            accessibilityLabel="Buy or rent"
          />
        </ScreenHeader>
        <View style={styles.form}>
          <FieldError message={errors.intent} />

          <View>
            <Legend words="Kind of property" />
            <KindTiles
              options={isShowingAll ? ALL_OPTIONS : FIRST_OPTIONS}
              values={draft.propertyTypes}
              onToggle={(kind) => update({ propertyTypes: toggled(draft.propertyTypes, kind) })}
            />
            <FieldError message={errors.propertyTypes} />
            {isShowingAll ? null : (
              <View style={styles.showAll}>
                <TextLink label="Show all kinds" onPress={() => setShowingAll(true)} />
              </View>
            )}
          </View>

          <View style={styles.fields}>
            <Field label="City" value={draft.city} onChangeText={(city) => update({ city })} error={errors.city} autoCapitalize="words" />
            <Field
              label="Localities"
              isOptional
              value={draft.localities}
              onChangeText={(localities) => update({ localities })}
              error={errors.localities}
              autoCapitalize="words"
              hint="Separate with commas, up to 10."
            />
          </View>

          <View>
            <Legend words="Budget" />
            <BudgetPicker draft={draft} update={update} />
            <FieldError message={errors.budgetBand} />
          </View>

          <View>
            <Legend words="Bedrooms" />
            <BedroomTrack values={draft.bedrooms} onToggle={(bedroom) => update({ bedrooms: toggled(draft.bedrooms, bedroom) })} />
          </View>

          <View>
            <View style={[styles.details, { borderColor: c.line }]}>
              <DisclosureRow
                title="Add size, furnishing and possession"
                subtitle={detailsSummary(draft) ?? 'Optional'}
                onPress={() => setAddingDetails(true)}
              />
            </View>
            <FieldError message={errors.areaMin ?? errors.areaMax} />
          </View>

          <View>
            <Field
              label="Anything else"
              isOptional
              multiline
              multilineHeight={104}
              maxLength={NOTE_MAX}
              value={draft.note}
              onChangeText={(note) => update({ note })}
              error={errors.note}
              hint="Phone numbers, emails and links are removed."
            />
          </View>

          <View accessibilityRole="radiogroup" accessibilityLabel="How they reach you">
            <Legend words="How they reach you" />
            {CONTACT.map((option) => (
              <RadioRow
                key={option.value}
                label={option.label}
                detail={option.detail}
                isSelected={draft.contactPreference === option.value}
                onSelect={() => update({ contactPreference: option.value })}
              />
            ))}
          </View>
        </View>
      </ScrollView>
      <StatusBarCover tone="properties" />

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

      <DetailsSheet isVisible={isAddingDetails} onClose={() => setAddingDetails(false)} draft={draft} errors={errors} update={update} />
    </View>
  );
}

function Legend({ words }: { words: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.heading, styles.legend, { color: c.ink }]} accessibilityRole="header">
      {words}
    </Text>
  );
}

/** The price ranges as rising bars, with "Any budget" (and a saved budget the bars do not name) under them. */
function BudgetPicker({ draft, update }: { draft: RequirementDraft; update: Update }) {
  const bands = bandsFor(draft);
  const isRange = (band: (typeof bands)[number]) =>
    band.id !== 'saved' && (band.minPaise !== undefined || band.maxPaise !== undefined);
  const choose = (budgetBand: string) => update({ budgetBand });
  return (
    <View style={styles.budget}>
      <BudgetBars
        shortest={84}
        step={24}
        bars={bands.filter(isRange).map((band) => ({
          ...budgetBarWords(band.minPaise, band.maxPaise),
          isSelected: draft.budgetBand === band.id,
          onPress: () => choose(band.id),
        }))}
      />
      <View style={styles.chips}>
        {bands
          .filter((band) => !isRange(band))
          .map((band) => (
            <Chip
              key={band.id}
              role="radio"
              label={band.label}
              isSelected={draft.budgetBand === band.id}
              onPress={() => choose(band.id)}
            />
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  form: { paddingHorizontal: pageEdge, paddingTop: 24, gap: 30 },
  showAll: { marginTop: 4, alignItems: 'flex-start' },
  fields: { gap: 18 },
  budget: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  details: { paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  legend: { marginBottom: 12 },
  send: { gap: 12 },
});
