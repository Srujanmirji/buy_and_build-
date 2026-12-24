import { StyleSheet, Text, View } from 'react-native';
import type { FurnishingItems } from '@buybuild/contracts/types';
import { Stepper } from '@/features/ui/Stepper';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX, withItemCount } from './listingDisplay';

interface FurnishingItemsPickerProps {
  items: FurnishingItems;
  onChange: (items: FurnishingItems) => void;
}

/**
 * How many of each item comes with a furnished home, so a buyer reads
 * "3 × Fan · Geyser" rather than guessing what "semi-furnished" means. The
 * website's list, in its order.
 */
export function FurnishingItemsPicker({ items, onChange }: FurnishingItemsPickerProps) {
  const c = useColors();
  return (
    <View style={styles.list}>
      {FURNISHING_ITEMS.map((item) => (
        <View key={item.value} style={styles.row}>
          <Text style={[textStyles.body, styles.label, { color: c.ink }]}>{item.label}</Text>
          <Stepper
            label={item.label}
            value={items[item.value] ?? 0}
            min={0}
            max={FURNISHING_ITEM_MAX}
            onChange={(count) => onChange(withItemCount(items, item.value, count))}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  label: { flexShrink: 1 },
});
