import { StyleSheet, View } from 'react-native';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';
import type { SortOrder } from './searchFilters';

export const SORT_LABELS: Record<SortOrder, string> = {
  recent: 'Newest first',
  price_low_high: 'Price: low to high',
  price_high_low: 'Price: high to low',
};

/** The same, beside the result count. */
export const SORT_SHORT: Record<SortOrder, string> = {
  recent: 'Newest',
  price_low_high: 'Low to high',
  price_high_low: 'High to low',
};

export interface SortSheetProps {
  isVisible: boolean;
  sort: SortOrder;
  onChoose: (next: SortOrder) => void;
  onClose: () => void;
}

/** The order of the results, from "Newest first" on Search. */
export function SortSheet({ isVisible, sort, onChoose, onClose }: SortSheetProps) {
  return (
    <Sheet isVisible={isVisible} title="Sort by" onClose={onClose}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Sort by" style={styles.options}>
        {(Object.keys(SORT_LABELS) as SortOrder[]).map((order) => (
          <RadioRow key={order} label={SORT_LABELS[order]} isSelected={order === sort} onSelect={() => onChoose(order)} />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // The rows bring 4 of their own above and below; page 2 draws 12 over them and 50 under.
  options: { marginTop: -4, marginBottom: 18 },
});
