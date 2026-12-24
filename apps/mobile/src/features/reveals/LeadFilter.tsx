import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { LeadStatus } from '@buybuild/contracts/types';
import { LEAD_STATUSES } from '@/features/estate/myListings';
import { useColors } from '@/lib/useColors';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';

export interface LeadFilterProps {
  /** Null is All. */
  selected: LeadStatus | null;
  onSelect: (status: LeadStatus | null) => void;
}

const OPTIONS: readonly { id: LeadStatus | null; label: string }[] = [{ id: null, label: 'All' }, ...LEAD_STATUSES];

/**
 * All, New, Called, Visit planned, Closed: words in one line, the chosen one in
 * a white pill. Spread across the page where they fit; on a narrow phone or at
 * large text the row scrolls sideways rather than wrapping.
 */
export function LeadFilter({ selected, onSelect }: LeadFilterProps) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {OPTIONS.map((option) => {
        const isSelected = option.id === selected;
        return (
          <Pressable
            key={option.label}
            onPress={() => onSelect(option.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [styles.option, isSelected && [styles.on, { backgroundColor: c.ink }], pressed && styles.pressed]}
          >
            <Text style={[isSelected ? textStyles.labelStrong : textStyles.label, { color: isSelected ? c.onInk : c.inkSoft }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // 6 less at the right, so the last word, not its padding, meets the margin.
  row: { flexGrow: 1, justifyContent: 'space-between', paddingLeft: pageEdge, paddingRight: pageEdge - 6 },
  option: {
    minWidth: minTouch,
    minHeight: minTouch,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { paddingHorizontal: 18 },
  pressed: { opacity: 0.75 },
});
