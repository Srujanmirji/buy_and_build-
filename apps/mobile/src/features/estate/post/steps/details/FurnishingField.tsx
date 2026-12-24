import { View } from 'react-native';
import { FURNISHING_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { TextLink } from '@/features/ui/TextLink';
import { ChoiceGroup, Note, type FieldsProps } from '../../fields';
import { furnishingNeed } from '../../stepPlan';

/** Furnishing. A furnished answer opens what comes with it: a furnished home may not be saved without that. */
export function FurnishingField({ draft, errors, update, onPick }: FieldsProps & { onPick: () => void }) {
  const need = furnishingNeed(draft);
  return (
    <View style={{ gap: 8 }}>
      <ChoiceGroup
        legend="Furnishing"
        options={FURNISHING_OPTIONS}
        value={draft.furnishing}
        onChange={(furnishing) => {
          update({ furnishing });
          if (furnishing !== 'unfurnished') onPick();
        }}
        error={errors.furnishingItems}
        isSegmented
        isOptional
      />
      {need && !need.isMet && !errors.furnishingItems ? <Note>{need.hint}</Note> : null}
      {errors.furnishingItems ? <TextLink label="Choose what comes with it" onPress={onPick} /> : null}
    </View>
  );
}
