import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { bighaDefault } from '@buybuild/utils/listing-form/land-units';
import { areaUnitPatch, decimal } from '@buybuild/utils/listing-form/post-inputs';
import { AREA_UNITS } from '@buybuild/utils/listing-form/post-property';
import { NumberField } from '@/features/ui/NumberField';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';
import { Field, FieldError, type FieldsProps } from '../../fields';
import { labelOf, plainNumber } from '../../rowValues';

/** The area in large type, with its unit as a button: every area on the listing is in that unit. */
export function AreaField({ label, draft, errors, update }: FieldsProps & { label: string }) {
  const [isChoosing, setChoosing] = useState(false);
  const usualBigha = bighaDefault(draft.state);
  return (
    <View style={styles.area}>
      <NumberField
        label={label}
        kind="number"
        hasDecimals
        value={plainNumber(draft.area)}
        onChangeText={(text) => update({ area: decimal(text) })}
        unit={{ label: labelOf(AREA_UNITS, draft.areaUnit) || 'sq ft', onPress: () => setChoosing(true) }}
        hasError={Boolean(errors.area)}
      />
      <FieldError message={errors.area} />
      {draft.areaUnit === 'bigha' ? (
        <Field
          label="1 bigha here is (sq ft)"
          keyboardType="decimal-pad"
          value={draft.bighaSqft}
          onChangeText={(text) => update({ bighaSqft: decimal(text) })}
          hint={
            usualBigha === undefined
              ? 'A bigha differs from place to place. Check the land record for its size here.'
              : `Usual in ${draft.state}. It varies by district, so check the land record.`
          }
          error={errors.bighaSqft}
        />
      ) : null}
      <Sheet isVisible={isChoosing} title="Area unit" onClose={() => setChoosing(false)}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Area unit">
          {AREA_UNITS.map((option) => (
            <RadioRow
              key={option.value}
              label={option.label}
              isSelected={option.value === draft.areaUnit}
              onSelect={() => {
                update(areaUnitPatch(draft, option.value));
                setChoosing(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { gap: 12 },
});
