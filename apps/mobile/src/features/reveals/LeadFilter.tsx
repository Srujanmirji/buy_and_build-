import { ScrollView, StyleSheet } from 'react-native';
import type { LeadStatus } from '@buybuild/contracts/types';
import { LEAD_STATUSES } from '@/features/estate/myListings';
import { Chip } from '@/features/ui/Chip';
import { pageEdge } from '@/lib/theme';

export interface LeadFilterProps {
  /** Null is All. */
  selected: LeadStatus | null;
  onSelect: (status: LeadStatus | null) => void;
  /** How many leads a choice shows. Left out while that is not known. */
  countOf?: (status: LeadStatus | null) => number;
}

const OPTIONS: readonly { id: LeadStatus | null; label: string }[] = [
  { id: null, label: 'All' },
  ...LEAD_STATUSES,
];

/** All, New, Called, Visit planned, Closed: chips in one row that scrolls sideways, edge to edge. */
export function LeadFilter({ selected, onSelect, countOf }: LeadFilterProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.bleed}
      contentContainerStyle={styles.row}
    >
      {OPTIONS.map((option) => (
        <Chip
          key={option.label}
          label={countOf ? `${option.label} ${countOf(option.id)}` : option.label}
          isSelected={option.id === selected}
          onPress={() => onSelect(option.id)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -pageEdge },
  row: { paddingHorizontal: pageEdge, gap: 8 },
});
