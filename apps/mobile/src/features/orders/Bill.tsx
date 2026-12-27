import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FactRows } from '@/features/ui/FactRows';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { displayMaxScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { SummaryRow } from './quote';

interface BillProps {
  title: string;
  /** Strong rows are the totals: large, under a line. */
  rows: readonly SummaryRow[];
  /** Under the total: a note, a button. */
  children?: ReactNode;
}

/** A bill as its own white card. The amounts are the caller's; nothing is added up here. */
export function Bill({ title, rows, children }: BillProps) {
  const c = useColors();
  return (
    <OverlapCard>
      <View style={styles.bill}>
        <SectionTitle title={title} variant="heading" />
        <FactRows facts={rows.filter((row) => !row.isStrong)} />
        {rows
          .filter((row) => row.isStrong)
          .map(({ label, value }) => (
            <View key={label} style={[styles.total, { borderTopColor: c.line }]} accessible accessibilityLabel={`${label}, ${value}`}>
              <Text style={[textStyles.heading, styles.label, { color: c.ink }]}>{label}</Text>
              <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
                {value}
              </Text>
            </View>
          ))}
        {children}
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  bill: { gap: 8 },
  // A long total goes under its name on a narrow phone.
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, paddingTop: 10, borderTopWidth: 1 },
  label: { flexGrow: 1 },
});
