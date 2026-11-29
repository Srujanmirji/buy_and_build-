import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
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

/** The order of the results (screen 3's "Newest first ▾"). */
export function SortSheet({ isVisible, sort, onChoose, onClose }: SortSheetProps) {
  const c = useColors();

  return (
    <Sheet isVisible={isVisible} title="Sort by" onClose={onClose}>
      <View accessibilityRole="radiogroup">
        {(Object.keys(SORT_LABELS) as SortOrder[]).map((order) => {
          const isChosen = order === sort;
          return (
            <Pressable
              key={order}
              onPress={() => onChoose(order)}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen }}
              style={({ pressed }) => [styles.row, { borderColor: c.border }, pressed && { backgroundColor: c.surfaceDim }]}
            >
              <Text style={[textStyles.body, styles.label, { color: c.ink }]}>{SORT_LABELS[order]}</Text>
              {isChosen ? <Icon name="check" size={20} color={c.actionText} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { flex: 1 },
});
