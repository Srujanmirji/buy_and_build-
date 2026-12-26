import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { minTouch, radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Fact, IconFact } from './detailModel';
import { itemIcon } from './itemIcons';

/** The drawn pieces every kind of property page is built from. */

export function Section({
  title,
  link,
  gap = 8,
  children,
}: {
  title: string;
  /** "See all", "All photos": at the right of the title. */
  link?: { label: string; accessibilityLabel: string; onPress: () => void };
  /** Under the title's row; a paragraph or a note is drawn closer. */
  gap?: number;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[styles.section, { backgroundColor: c.page }]}>
      <View style={styles.head}>
        <View style={styles.title}>
          <SectionTitle title={title} />
        </View>
        {link ? <TextLink {...link} variant="section" /> : null}
      </View>
      <View style={{ marginTop: gap }}>{children}</View>
    </View>
  );
}

/** A grid of equal columns: a last row that is short keeps the others' widths. */
export function Grid<T>({
  items,
  columns,
  gap,
  rowGap = gap,
  render,
}: {
  items: readonly T[];
  columns: number;
  gap: number;
  rowGap?: number;
  render: (item: T) => ReactNode;
}) {
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, row) => items.slice(row * columns, (row + 1) * columns));
  return (
    <View style={{ gap: rowGap }}>
      {rows.map((row, index) => (
        <View key={index} style={[styles.row, { gap }]}>
          {Array.from({ length: columns }, (_, column) => (
            <View key={column} style={styles.cell}>
              {row[column] === undefined ? null : render(row[column])}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Figures, three to a row: an icon, the answer and its name under it. */
export function IconFacts({ facts }: { facts: readonly IconFact[] }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Three across is too narrow for "Under construction" with large text.
  const isTight = width / fontScale < 330;
  return (
    <Grid
      items={facts}
      columns={isTight ? 2 : 3}
      gap={12}
      rowGap={16}
      render={({ icon, label, value }) => (
        <View style={styles.fact} accessible accessibilityLabel={`${label}, ${value}`}>
          <Icon name={icon} size={22} color={c.ink} />
          <Text style={[textStyles.rowTitle, styles.factValue, { color: c.ink }]}>{value}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{label}</Text>
        </View>
      )}
    />
  );
}

/** Things a home has, two to a row, each with its picture. */
export function IconList({ names }: { names: readonly string[] }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <Grid
      items={names}
      columns={fontScale > stackFromScale ? 1 : 2}
      gap={12}
      rowGap={18}
      render={(name) => (
        <View style={styles.item}>
          <Icon name={itemIcon(name)} size={20} color={c.ink} />
          <Text style={[textStyles.body, styles.itemName, { color: c.ink }]}>{name}</Text>
        </View>
      )}
    />
  );
}

export interface MediaPill {
  label: string;
  accessibilityLabel?: string;
  /** Left out, the pill only says something: "Sold". */
  onPress?: () => void;
}

/** Dark pills over the foot of the opening photo: how many photos and plans there are, or that the home is sold. */
export function MediaPills({ pills }: { pills: readonly MediaPill[] }) {
  const c = useColors();
  return (
    <View style={styles.pills}>
      {pills.map(({ label, accessibilityLabel, onPress }) => (
        <Pressable
          key={label}
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : 'text'}
          accessibilityLabel={accessibilityLabel ?? label}
          // The pill is drawn 26 high; the finger gets the full target.
          style={({ pressed }) => [styles.pillTarget, pressed && styles.pressed]}
        >
          <View style={[styles.pill, { backgroundColor: c.ink }]}>
            <Text style={[textStyles.noteStrong, { color: c.onInk }]}>{label}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** The foot of a page: a short second button, and the main one with the room that is left. With large text they stack. */
export function FootButtons({ side, children }: { side?: ReactNode; children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const isStacked = fontScale > stackFromScale;
  return (
    <View style={isStacked ? styles.stackedFoot : styles.foot}>
      {side ? <View style={!isStacked && styles.footSide}>{side}</View> : null}
      <View style={!isStacked && styles.footMain}>{children}</View>
    </View>
  );
}

/** Facts in their card, under a line saying whose word they are. */
export function NotedFacts({ note, rows }: { note?: string; rows: readonly Fact[] }) {
  const c = useColors();
  return (
    <View style={styles.noted}>
      {note ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{note}</Text> : null}
      <FactRows facts={rows} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  head: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 16 },
  title: { flex: 1 },
  row: { flexDirection: 'row' },
  cell: { flex: 1 },
  fact: { gap: 1 },
  factValue: { marginTop: 5 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemName: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  pillTarget: { minHeight: minTouch, justifyContent: 'flex-end' },
  pill: { minHeight: 26, paddingHorizontal: 11, justifyContent: 'center', borderRadius: radius.pill },
  pressed: { opacity: 0.75 },
  foot: { flexDirection: 'row', gap: 10 },
  stackedFoot: { gap: 10 },
  footSide: { flexShrink: 0 },
  footMain: { flex: 1 },
  noted: { gap: 12 },
});
