import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { bighaDefault } from '@buybuild/utils/listing-form/land-units';
import { areaUnitPatch, decimal } from '@buybuild/utils/listing-form/post-inputs';
import { AREA_UNITS } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { NumberField } from '@/features/ui/NumberField';
import { cleanNumber, groupIndian } from '@/features/ui/numberText';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Field, FieldError, type FieldsProps } from '../../fields';
import { labelOf, plainNumber } from '../../rowValues';

/**
 * The area with its unit as a button: every area on the listing is in that
 * unit. Drawn large, or as an ordinary field where the room comes first.
 */
export function AreaField({ label, isSmall = false, draft, errors, update }: FieldsProps & { label: string; isSmall?: boolean }) {
  const [isChoosing, setChoosing] = useState(false);
  const usualBigha = bighaDefault(draft.state);
  const unit = { label: labelOf(AREA_UNITS, draft.areaUnit) || 'sq ft', onPress: () => setChoosing(true) };
  const number = { label, value: plainNumber(draft.area), onChangeText: (text: string) => update({ area: decimal(text) }), hasError: Boolean(errors.area) };
  return (
    <View style={styles.area}>
      {isSmall ? <SmallNumber {...number} unit={unit} /> : <NumberField {...number} kind="number" hasDecimals unit={unit} />}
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

interface SmallNumberProps {
  label: string;
  value: string;
  onChangeText: (digits: string) => void;
  hasError: boolean;
  unit: { label: string; onPress: () => void };
}

function SmallNumber({ label, value, onChangeText, hasError, unit }: SmallNumberProps) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
      <View style={[styles.box, { backgroundColor: c.surface, borderColor: hasError ? c.danger : c.controlLine }]}>
        <TextInput
          value={groupIndian(value)}
          onChangeText={(text) => onChangeText(cleanNumber(text, true))}
          inputMode="decimal"
          cursorColor={c.ink}
          accessibilityLabel={`${label}, ${unit.label}`}
          style={[textStyles.body, styles.input, { color: c.ink }]}
        />
        <Pressable
          onPress={unit.onPress}
          accessibilityRole="button"
          accessibilityLabel={`Unit, ${unit.label}`}
          accessibilityHint="Choose another unit"
          style={({ pressed }) => [styles.unit, pressed && styles.pressed]}
        >
          <Text style={[textStyles.label, { color: c.ink }]}>{unit.label}</Text>
          <Icon name="chevronDown" size={20} color={c.ink} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { gap: 12 },
  field: { gap: 8 },
  box: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderWidth: 1.5, borderRadius: radius.control, borderCurve: 'continuous' },
  input: { flex: 1, minHeight: 53, paddingVertical: 0, paddingHorizontal: 0 },
  unit: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pressed: { opacity: 0.75 },
});
