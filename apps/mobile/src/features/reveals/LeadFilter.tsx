import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import type { LeadStatus } from '@buybuild/contracts/types';
import { LEAD_STATUSES } from '@/features/estate/myListings';
import { Chip } from '@/features/ui/Chip';
import { pageEdge } from '@/lib/theme';
import { LEAD_SINCE_OPTIONS, type LeadSince } from './leadSince';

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

/** Chips in one row that scrolls sideways, edge to edge. */
function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.bleed}
      contentContainerStyle={styles.row}
    >
      {children}
    </ScrollView>
  );
}

/** When the buyer asked: any time, or the last 7 or 30 days. */
export function LeadSinceFilter({
  selected,
  onSelect,
}: {
  selected: LeadSince | null;
  onSelect: (since: LeadSince | null) => void;
}) {
  return (
    <ChipRow>
      {LEAD_SINCE_OPTIONS.map((option) => (
        <Chip
          key={option.label}
          label={option.label}
          accessibilityLabel={`Asked: ${option.label}`}
          isSelected={option.id === selected}
          onPress={() => onSelect(option.id)}
        />
      ))}
    </ChipRow>
  );
}

/** All, New, Called, Visit planned, Closed. */
export function LeadFilter({ selected, onSelect, countOf }: LeadFilterProps) {
  return (
    <ChipRow>
      {OPTIONS.map((option) => (
        <Chip
          key={option.label}
          label={countOf ? `${option.label} ${countOf(option.id)}` : option.label}
          isSelected={option.id === selected}
          onPress={() => onSelect(option.id)}
        />
      ))}
    </ChipRow>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -pageEdge },
  row: { paddingHorizontal: pageEdge, gap: 8 },
});
