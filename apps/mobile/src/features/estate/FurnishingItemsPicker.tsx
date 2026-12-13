import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { FurnishingItems } from '@buybuild/contracts/types';
import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX, withItemCount } from './listingDisplay';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * How many of each item comes with a furnished home, so a buyer reads
 * "3 × Fan · Geyser" rather than guessing what "semi-furnished" means. The
 * website's list, in its order.
 */
export function FurnishingItemsPicker({
  items,
  onChange,
  disabled,
}: {
  items: FurnishingItems;
  onChange: (items: FurnishingItems) => void;
  disabled: boolean;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>
        What comes with it <Text style={styles.optional}>(optional)</Text>
      </Text>
      {FURNISHING_ITEMS.map((item) => {
        const count = items[item.value] ?? 0;
        const name = item.label.toLowerCase();
        return (
          <View key={item.value} style={[styles.row, count > 0 && styles.rowOn]}>
            <Text style={[styles.itemLabel, count > 0 && styles.itemLabelOn]}>{item.label}</Text>
            <View style={styles.stepper}>
              <Step
                symbol="−"
                label={`One fewer ${name}`}
                disabled={disabled || count === 0}
                onPress={() => onChange(withItemCount(items, item.value, count - 1))}
              />
              <Text style={styles.count} accessibilityLabel={`${item.label}: ${count}`}>
                {count}
              </Text>
              <Step
                symbol="+"
                label={`One more ${name}`}
                disabled={disabled || count >= FURNISHING_ITEM_MAX}
                onPress={() => onChange(withItemCount(items, item.value, count + 1))}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Step({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Text style={[styles.stepText, disabled && styles.stepTextOff]}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6, marginTop: 14 },
  label: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  optional: { fontFamily: fonts.regular, textTransform: 'none' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingLeft: 14,
  },
  rowOn: { borderColor: colors.success, backgroundColor: colors.successPale },
  itemLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.ink },
  itemLabelOn: { fontFamily: fonts.bold },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  stepText: { fontSize: 20, fontFamily: fonts.headingBold, color: colors.ink },
  stepTextOff: { color: colors.placeholder },
  count: { minWidth: 20, textAlign: 'center', fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
});
