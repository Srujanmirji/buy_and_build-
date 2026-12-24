import { StyleSheet, View } from 'react-native';
import { Field } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { ChipGroup } from './ChipGroup';
import { FURNISHING_OPTIONS, POSSESSION_OPTIONS, type RequirementDraft, type RequirementErrors } from './requirementForm';

interface DetailsSheetProps {
  isVisible: boolean;
  onClose: () => void;
  draft: RequirementDraft;
  errors: RequirementErrors;
  update: (patch: Partial<RequirementDraft>) => void;
}

/** What is chosen behind "Add size, furnishing and possession", or null when nothing is. */
export function detailsSummary(draft: RequirementDraft): string | null {
  const min = draft.areaMin.trim();
  const max = draft.areaMax.trim();
  const area = min && max ? `${min} to ${max} sq ft` : min ? `${min} sq ft and above` : max ? `Up to ${max} sq ft` : '';
  const furnishing = FURNISHING_OPTIONS.filter((option) => draft.furnishing.includes(option.value)).map((option) => option.label);
  const possession = POSSESSION_OPTIONS.find((option) => option.value === draft.possession)?.label;
  return [area, ...furnishing, possession].filter(Boolean).join(' · ') || null;
}

/** The optional half of the requirement form. */
export function DetailsSheet({ isVisible, onClose, draft, errors, update }: DetailsSheetProps) {
  const toggleFurnishing = (value: string) =>
    update({
      furnishing: draft.furnishing.includes(value) ? draft.furnishing.filter((each) => each !== value) : [...draft.furnishing, value],
    });

  return (
    <Sheet
      isVisible={isVisible}
      title="Size, furnishing and possession"
      onClose={onClose}
      footer={<Button label="Done" onPress={onClose} />}
    >
      <View style={styles.body}>
        <View style={styles.areas}>
          <Field
            label="Smallest area"
            isOptional
            keyboardType="number-pad"
            suffix="sq ft"
            value={draft.areaMin}
            onChangeText={(areaMin) => update({ areaMin })}
            error={errors.areaMin}
          />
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
        <ChipGroup legend="Furnishing" role="checkbox" options={FURNISHING_OPTIONS} values={draft.furnishing} onToggle={toggleFurnishing} />
        {draft.intent === 'buy' ? (
          <ChipGroup
            legend="Possession"
            role="radio"
            options={POSSESSION_OPTIONS}
            values={[draft.possession]}
            onToggle={(possession) => update({ possession: draft.possession === possession ? '' : possession })}
          />
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 32 }, areas: { gap: 20 } });
