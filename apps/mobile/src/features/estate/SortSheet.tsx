import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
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

const SORT_NOTES: Record<SortOrder, string> = {
  recent: 'Posted most recently',
  price_low_high: 'Cheapest at the top',
  price_high_low: 'Dearest at the top',
  area_low_high: 'Least space at the top',
  area_high_low: 'Most space at the top',
};

/** The order of the results. A draft until "Show homes", so Close leaves the list as it was. */
export function SortSheet({ isVisible, sort, hasArea, onChoose, onClose }: SortSheetProps) {
  const c = useColors();
  const [draft, setDraft] = useState(sort);
  const [wasVisible, setWasVisible] = useState(isVisible);
  if (isVisible !== wasVisible) {
    setWasVisible(isVisible);
    if (isVisible) setDraft(sort);
  }
  const orders = (Object.keys(SORT_LABELS) as SortOrder[]).filter(
    (order) => hasArea || !order.startsWith('area_'),
  );
  return (
    <Sheet
      isVisible={isVisible}
      title="Sort by"
      onClose={onClose}
      footer={<Button label="Show results" onPress={() => onChoose(draft)} />}
    >
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Sort by"
        style={[styles.card, { backgroundColor: c.page }]}
      >
        {orders.map((order, index) => (
          <Pressable
            key={order}
            onPress={() => setDraft(order)}
            accessibilityRole="radio"
            accessibilityLabel={`${SORT_LABELS[order]}, ${SORT_NOTES[order]}`}
            accessibilityState={{ checked: order === draft }}
            style={({ pressed }) => [
              styles.row,
              index > 0 && [styles.divided, { borderColor: c.line }],
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.words}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{SORT_LABELS[order]}</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>{SORT_NOTES[order]}</Text>
            </View>
            <View style={[styles.ring, { borderColor: order === draft ? c.accent : c.ink }]}>
              {order === draft ? (
                <View style={[styles.dot, { backgroundColor: c.accent }]} />
              ) : null}
            </View>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 64, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divided: { borderTopWidth: 1 },
  words: { flex: 1 },
  ring: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 12, height: 12, borderRadius: radius.pill },
  pressed: { opacity: 0.75 },
});
