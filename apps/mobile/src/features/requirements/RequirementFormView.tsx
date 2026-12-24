import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { Field, FieldError } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { RadioRow } from '@/features/ui/RadioRow';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { Segmented } from '@/features/ui/Segmented';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';
import { ChipGroup } from './ChipGroup';
import { DetailsSheet, detailsSummary } from './DetailsSheet';
import {
  NOTE_MAX,
  REQUIREMENT_TYPE_OPTIONS,
  SEARCH_BEDROOM_OPTIONS,
  bandsFor,
  intentPatch,
  requirementErrors,
  type Intent,
  type RequirementDraft,
  type RequirementErrors,
  type RequirementPropertyType,
} from './requirementForm';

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
}

/** "Post what you are looking for", and the same form to change one. Every rule is in requirementForm.ts. */
export function RequirementFormView({ initial, saved, title, submitLabel, onSubmit, failure, isSending }: Props) {
  const c = useColors();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<RequirementErrors>({});
  // A saved kind that is not among the first six must not be hidden.
  const [isShowingAll, setShowingAll] = useState(() => initial.propertyTypes.some((kind) => !FIRST_KINDS.includes(kind)));
  const [isAddingDetails, setAddingDetails] = useState(false);
  const update = (patch: Partial<RequirementDraft>) => {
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
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.page}
      >
        <ScreenHeader leading="back" title={title} subtitle={'Describe the home once.\nAgents, builders and owners come to you.'} />
        <View style={styles.form}>
          <Segmented<Intent | ''>
            options={INTENTS}
            selected={draft.intent}
            onSelect={(intent) => {
              if (intent !== '' && intent !== draft.intent) update(intentPatch(intent));
            }}
            accessibilityLabel="Buy or Rent"
          />
          <FieldError message={errors.intent} />

          <View style={styles.section}>
            <ChipGroup
              legend="Kind of property"
              role="checkbox"
              options={isShowingAll ? ALL_OPTIONS : FIRST_OPTIONS}
              values={draft.propertyTypes}
              onToggle={(kind) => update({ propertyTypes: toggled(draft.propertyTypes, kind) })}
              error={errors.propertyTypes}
            />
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

          <View style={styles.section}>
            <ChipGroup
              legend="Budget"
              role="radio"
              options={bandsFor(draft).map((band) => ({ value: band.id, label: band.label }))}
              values={[draft.budgetBand]}
              onToggle={(budgetBand) => update({ budgetBand })}
              error={errors.budgetBand}
            />
          </View>

          <View style={styles.section}>
            <ChipGroup
              legend="Bedrooms"
              role="checkbox"
              options={SEARCH_BEDROOM_OPTIONS}
              values={draft.bedrooms}
              onToggle={(bedrooms) => update({ bedrooms: toggled(draft.bedrooms, bedrooms) })}
            />
          </View>

          <View style={styles.details}>
            <DisclosureRow
              title="Add size, furnishing and possession"
              subtitle={detailsSummary(draft) ?? 'Optional'}
              onPress={() => setAddingDetails(true)}
            />
            <FieldError message={errors.areaMin ?? errors.areaMax} />
          </View>

          <View style={styles.note}>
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

          <View style={styles.section} accessibilityRole="radiogroup" accessibilityLabel="How they reach you">
            <Text style={[textStyles.heading, styles.legend, { color: c.ink }]} accessibilityRole="header">
              How they reach you
            </Text>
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
      <StatusBarCover />

      <StickyAction>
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  form: { paddingHorizontal: pageEdge, paddingTop: 28 },
  section: { marginTop: 44 },
  showAll: { marginTop: 4, alignItems: 'flex-start' },
  fields: { marginTop: 36, gap: 20 },
  details: { marginTop: 36 },
  note: { marginTop: 32 },
  legend: { marginBottom: 16 },
  send: { gap: 12 },
});
