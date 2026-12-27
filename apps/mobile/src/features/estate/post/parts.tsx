import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The layout the posting steps share, as the page 4 boards draw it: white cards on the section's ground. */

interface BlockProps {
  /** Left out where a board draws the card with no heading. */
  title?: string;
  /** Everything in the card can be left out. */
  isOptional?: boolean;
  children: ReactNode;
}

/** A white card of questions that belong together, "Optional" at its right where all of it is. */
export function Block({ title, isOptional = false, children }: BlockProps) {
  const c = useColors();
  return (
    <View style={[styles.card, styles.block, { backgroundColor: c.page }]}>
      {title ? (
        <SectionTitle title={title} variant="heading" note={isOptional ? 'Optional' : undefined} />
      ) : null}
      {children}
    </View>
  );
}

/** What follows in a card, under a line across it. */
export function Ruled({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.ruled, { borderTopColor: c.line }]}>{children}</View>;
}

/** A heading on the ground, with its white card or tiles under it. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle title={title} />
      {children}
    </View>
  );
}

/** A question inside a card: smaller than the card's own heading. */
export function SubLegend({ children, note }: { children: string; note?: string }) {
  const c = useColors();
  return (
    <View style={styles.legend}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
        {children}
      </Text>
      {note ? <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text> : null}
    </View>
  );
}

interface TipCardProps {
  icon: IconName;
  title: string;
  children: ReactNode;
  tone?: 'tint' | 'plain' | 'good' | 'danger';
}

/** An icon and a few words that explain something: "Our team looks at it first". */
export function TipCard({ icon, title, children, tone = 'tint' }: TipCardProps) {
  const c = useColors();
  const fill = { tint: c.tint, plain: c.page, good: c.goodPale, danger: c.dangerPale }[tone];
  return (
    <View style={[styles.card, styles.tip, { backgroundColor: fill }]}>
      <Icon name={icon} size={22} color={tone === 'danger' ? c.danger : c.ink} />
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]} selectable={tone === 'danger'}>
          {children}
        </Text>
      </View>
    </View>
  );
}

interface RowActionProps {
  title: string;
  detail?: string;
  action: string;
  onPress: () => void;
}

/** A question answered elsewhere, with the way to it: "What comes with it", Change. */
export function RowAction({ title, detail, action, onPress }: RowActionProps) {
  const c = useColors();
  return (
    <View style={styles.rowAction}>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {detail ? <Text style={[textStyles.caption, { color: c.muted }]}>{detail}</Text> : null}
      </View>
      <Button
        label={action}
        size="small"
        variant="soft"
        accessibilityLabel={`${action}: ${title}`}
        onPress={onPress}
      />
    </View>
  );
}

export interface SumLine {
  label: string;
  value: string;
}

/** Amounts under each other, as plain lines. */
export function SumLines({ lines }: { lines: readonly SumLine[] }) {
  const c = useColors();
  return (
    <View style={styles.lines}>
      {lines.map((line) => (
        <View key={line.label} style={styles.line} accessible>
          <Text style={[textStyles.bodySmall, styles.words, { color: c.ink }]}>{line.label}</Text>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{line.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** What the typed amounts come to, on the pale tint: "What a tenant pays to move in". */
export function SumCard({
  title,
  lines,
  total,
  note,
}: {
  title: string;
  lines: readonly SumLine[];
  total: SumLine;
  note?: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.card, styles.sum, { backgroundColor: c.tint }]}>
      <SectionTitle title={title} variant="heading" />
      <SumLines lines={lines} />
      <View style={[styles.line, styles.total, { borderTopColor: c.tintStrong }]} accessible>
        <Text style={[textStyles.rowTitle, styles.words, { color: c.ink }]}>{total.label}</Text>
        <Text style={[textStyles.price, { color: c.ink }]}>{total.value}</Text>
      </View>
      {note ? <Text style={[textStyles.caption, { color: c.ink }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  block: { gap: 16 },
  ruled: { borderTopWidth: 1, paddingTop: 4 },
  // On top of the 12 between cards, so a new part of the page starts further down.
  section: { marginTop: 8, gap: 12 },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  tip: { flexDirection: 'row', gap: 12 },
  words: { flex: 1, gap: 2 },
  rowAction: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sum: { gap: 12 },
  lines: { gap: 10 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  total: { borderTopWidth: 1, paddingTop: 12 },
});
