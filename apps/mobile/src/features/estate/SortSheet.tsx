import { StyleSheet, View } from 'react-native';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';
import type { SortOrder } from './searchFilters';

export const SORT_LABELS: Record<SortOrder, string> = {
  recent: 'Newest first',
  price_low_high: 'Price: low to high',
  price_high_low: 'Price: high to low',
  area_low_high: 'Area: small to large',
  area_high_low: 'Area: large to small',
};

/** The same, beside the result count. */
export const SORT_SHORT: Record<SortOrder, string> = {
  recent: 'Newest',
  price_low_high: 'Low to high',
  price_high_low: 'High to low',
  area_low_high: 'Smallest',
  area_high_low: 'Largest',
};

export interface SortSheetProps {
  isVisible: boolean;
  sort: SortOrder;
  /** False for PGs, which let a bed and are not ordered by size. */
  hasArea: boolean;
  onChoose: (next: SortOrder) => void;
  onClose: () => void;
}

/** The order of the results, from "Newest first" on Search. */
export function SortSheet({ isVisible, sort, hasArea, onChoose, onClose }: SortSheetProps) {
  const orders = (Object.keys(SORT_LABELS) as SortOrder[]).filter((order) => hasArea || !order.startsWith('area_'));
  return (
    <Sheet isVisible={isVisible} title="Sort by" onClose={onClose}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Sort by" style={styles.options}>
        {orders.map((order) => (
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
