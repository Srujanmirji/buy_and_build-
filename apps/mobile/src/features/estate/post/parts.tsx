import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The layout the posting steps share, as the page 2 boards draw it. */

interface BlockProps {
  /** Left out where a board draws the part with no heading. */
  title?: string;
  isOptional?: boolean;
  children: ReactNode;
}

/** A heading, "Optional" at its right where the whole part is, and what is under it. */
export function Block({ title, isOptional = false, children }: BlockProps) {
  return (
    <View style={styles.block}>
      {title ? <SectionTitle title={title} variant="heading" note={isOptional ? 'Optional' : undefined} /> : null}
      {children}
    </View>
  );
}

/** A question inside a part: smaller than the part's own heading. */
export function SubLegend({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** The tinted panel that holds the questions belonging to one amount. */
export function PalePanel({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.panel, { backgroundColor: c.propertiesPale }]}>{children}</View>;
}

/**
 * Rows in one outlined card, a line between them. Each row draws the line above
 * itself (`RowItem`), and the card hides the first one: a row that renders
 * nothing then leaves no stray line.
 */
export function RowCard({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { borderColor: c.line, backgroundColor: c.page }]}>
      <View style={styles.rows}>{children}</View>
    </View>
  );
}

export function RowItem({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.row, { borderTopColor: c.line }]}>{children}</View>;
}

/** `RowCard` for plain controls such as switches: each child becomes a row. */
export function ToggleCard({ children }: { children: ReactNode }) {
  return (
    <RowCard>
      {Children.toArray(children)
        .filter(isValidElement)
        .map((child) => (
          <RowItem key={child.key}>{child}</RowItem>
        ))}
    </RowCard>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  panel: { padding: 18, gap: 18, borderRadius: radius.card, borderCurve: 'continuous' },
  card: { paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  rows: { marginTop: -1 },
  row: { borderTopWidth: 1 },
});
