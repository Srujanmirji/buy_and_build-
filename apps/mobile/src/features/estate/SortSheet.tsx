import { StyleSheet, View } from 'react-native';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';
import type { SortOrder } from './searchFilters';

export const SORT_LABELS: Record<SortOrder, string> = {
  recent: 'Newest first',
  price_low_high: 'Price: low to high',
  price_high_low: 'Price: high to low',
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
  // The sheet leaves 8 above and 16 below its content; the design draws 4 and 24 here.
  options: { marginTop: -4, marginBottom: 8 },
});
