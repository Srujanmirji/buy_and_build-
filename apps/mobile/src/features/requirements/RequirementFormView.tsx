import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { ChoiceGroup, CheckGroup, Field, FieldError, Note, fieldStyles } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { KeyboardSafeView } from '@/features/ui/KeyboardSafeView';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import {
  FURNISHING_OPTIONS,
  MAX_OPEN_REQUIREMENTS,
  MAX_PROPERTY_TYPES,
  NOTE_MAX,
  POSSESSION_OPTIONS,
  REQUIREMENT_TYPE_OPTIONS,
  SEARCH_BEDROOM_OPTIONS,
  bandsFor,
  intentPatch,
  requirementErrors,
  type Intent,
  type RequirementDraft,
  type RequirementErrors,
} from './requirementForm';

const INTENTS: readonly { value: Intent; label: string }[] = [
  { value: 'buy', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
];

const CONTACT: readonly { value: RequirementDraft['contactPreference']; label: string }[] = [
  { value: 'in_app', label: 'Keep my number private' },
  { value: 'share_phone', label: 'Share my number with responders' },
];

interface Props {
  initial: RequirementDraft;
  /** Set when changing a requirement: some saved answers cannot be taken away. */
  saved?: MyBuyerRequirement;
  submitLabel: string;
  /** Sends it. A rejection's message is shown above the button. */
  onSubmit: (draft: RequirementDraft) => Promise<void>;
  failure: string;
  isSending: boolean;
}

/** "Post what you are looking for", and the same form to change one. Every rule is in requirementForm.ts. */
export function RequirementFormView({ initial, saved, submitLabel, onSubmit, failure, isSending }: Props) {
  const c = useColors();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<RequirementErrors>({});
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
  };

  const toggleType = (value: RequirementDraft['propertyTypes'][number]) =>
    update({
      propertyTypes: draft.propertyTypes.includes(value)
        ? draft.propertyTypes.filter((each) => each !== value)
        : [...draft.propertyTypes, value],
    });

  return (
    <KeyboardSafeView>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={styles.page}
      >
        <Note>
          Describe the home you want once and let agents, builders and owners come to you. You can keep {MAX_OPEN_REQUIREMENTS} requirements
          open at a time.
        </Note>

        <ChoiceGroup
          legend="I want to"
          options={INTENTS}
          value={draft.intent}
          onChange={(intent) => update(intentPatch(intent))}
          error={errors.intent}
        />

        <View style={styles.group}>
          <Text style={[textStyles.headline, { color: c.ink }]}>Kind of property (up to {MAX_PROPERTY_TYPES})</Text>
          <View style={styles.wrap}>
            {REQUIREMENT_TYPE_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                isSelected={draft.propertyTypes.includes(option.value)}
                onPress={() => toggleType(option.value)}
              />
            ))}
          </View>
          <FieldError message={errors.propertyTypes} />
        </View>

        <Field label="City" value={draft.city} onChangeText={(city) => update({ city })} error={errors.city} autoCapitalize="words" />
        <Field
          label="Localities"
          isOptional
          value={draft.localities}
          onChangeText={(localities) => update({ localities })}
          error={errors.localities}
          hint="Separate with commas, up to 10."
        />

        <ChoiceGroup
          legend="Budget"
          isOptional
          options={bandsFor(draft).map((band) => ({ value: band.id, label: band.label }))}
          value={draft.budgetBand}
          onChange={(budgetBand) => update({ budgetBand })}
          error={errors.budgetBand}
        />

        <View style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label="Smallest area"
              isOptional
              keyboardType="number-pad"
              suffix="sq ft"
              value={draft.areaMin}
              onChangeText={(areaMin) => update({ areaMin })}
              error={errors.areaMin}
            />
          </View>
          <View style={fieldStyles.half}>
            <Field
              label="Largest area"
              isOptional
              keyboardType="number-pad"
              suffix="sq ft"
              value={draft.areaMax}
              onChangeText={(areaMax) => update({ areaMax })}
              error={errors.areaMax}
            />
          </View>
        </View>

        <CheckGroup
          legend="Bedrooms"
          options={SEARCH_BEDROOM_OPTIONS}
          values={draft.bedrooms as (typeof SEARCH_BEDROOM_OPTIONS)[number]['value'][]}
          onChange={(bedrooms) => update({ bedrooms })}
        />
        <CheckGroup
          legend="Furnishing"
          options={FURNISHING_OPTIONS}
          values={draft.furnishing as (typeof FURNISHING_OPTIONS)[number]['value'][]}
          onChange={(furnishing) => update({ furnishing })}
        />
        {draft.intent === 'buy' ? (
          <ChoiceGroup
            legend="Possession"
            isOptional
            options={POSSESSION_OPTIONS}
            value={draft.possession as (typeof POSSESSION_OPTIONS)[number]['value'] | ''}
            onChange={(possession) => update({ possession: draft.possession === possession ? '' : possession })}
          />
        ) : null}

        <Field
          label="Anything else"
          isOptional
          multiline
          maxLength={NOTE_MAX}
          value={draft.note}
          onChangeText={(note) => update({ note })}
          error={errors.note}
          hint="Phone numbers, emails and links are removed. Responders reach you the way you choose below."
        />

        <ChoiceGroup
          legend="How responders reach you"
          options={CONTACT}
          value={draft.contactPreference}
          onChange={(contactPreference) => update({ contactPreference })}
        />

        {failure ? (
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {failure}
          </Text>
        ) : null}
        <Button label={isSending ? 'Sending…' : submitLabel} isLoading={isSending} onPress={send} />
      </ScrollView>
    </KeyboardSafeView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 48, gap: 20 },
  group: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
