import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { FurnishingItems } from '@buybuild/contracts/types';
import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX, withItemCount } from './listingDisplay';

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
        const count = items[item.key] ?? 0;
        const name = item.label.toLowerCase();
        return (
          <View key={item.key} style={[styles.row, count > 0 && styles.rowOn]}>
            <Text style={[styles.itemLabel, count > 0 && styles.itemLabelOn]}>{item.label}</Text>
            <View style={styles.stepper}>
              <Step
                symbol="−"
                label={`One fewer ${name}`}
                disabled={disabled || count === 0}
                onPress={() => onChange(withItemCount(items, item.key, count - 1))}
              />
              <Text style={styles.count} accessibilityLabel={`${item.label}: ${count}`}>
                {count}
              </Text>
              <Step
                symbol="+"
                label={`One more ${name}`}
                disabled={disabled || count >= FURNISHING_ITEM_MAX}
                onPress={() => onChange(withItemCount(items, item.key, count + 1))}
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
  label: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  optional: { fontWeight: '400', textTransform: 'none' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 14,
  },
  rowOn: { borderColor: '#065f46', backgroundColor: '#ecfdf5' },
  itemLabel: { fontSize: 13, color: '#0f172a' },
  itemLabelOn: { fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  stepText: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  stepTextOff: { color: '#cbd5e1' },
  count: { minWidth: 20, textAlign: 'center', fontSize: 14, fontWeight: '700', color: '#0f172a' },
});
