import { View } from 'react-native';
import { FURNISHING_OPTIONS } from '@buybuild/utils/listing-form/post-inputs';
import { ChoiceGroup, FieldError, type FieldsProps } from '../../fields';
import { RowAction } from '../../parts';
import { named } from '../../rowValues';
import { furnishingNeed, stepFields } from '../../stepPlan';
import { includedValue } from './summaries';

const FURNISHING = named(FURNISHING_OPTIONS, { unfurnished: 'None', semi_furnished: 'Semi', fully_furnished: 'Full' });

export function Furnishing({ draft, update, onPick }: FieldsProps & { onPick?: () => void }) {
  return (
    <ChoiceGroup
      legend="Furnishing"
      options={FURNISHING}
      value={draft.furnishing}
      onChange={(furnishing) => {
        update({ furnishing });
        if (furnishing !== 'unfurnished') onPick?.();
      }}
      isSegmented
    />
  );
}

/** Furnishing. A furnished answer opens what comes with it: a furnished home may not be saved without that. */
export function FurnishingField({ onPick, ...fields }: FieldsProps & { onPick: () => void }) {
  const { draft, errors } = fields;
  const need = furnishingNeed(draft);
  const included = includedValue(draft.furnishingItems);
  return (
    <>
      <Furnishing {...fields} onPick={onPick} />
      {stepFields('details', draft).includes('furnishingItems') ? (
        <View>
          <RowAction title="What comes with it" detail={included || (need?.hint ?? 'Optional')} action={included ? 'Change' : 'Add'} onPress={onPick} />
          <FieldError message={errors.furnishingItems} />
        </View>
      ) : null}
    </>
  );
}
