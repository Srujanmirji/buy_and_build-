import type { ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { FactRows } from '@/features/ui/FactRows';
import { Icon, type IconName } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { fonts, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Fact } from './detailModel';

/** The drawn pieces every kind of property page is built from. */

export function Section({
  title,
  link,
  isFlush = false,
  gap = 8,
  children,
}: {
  title: string;
  /** "See all", "All photos": at the right of the title. */
  link?: { label: string; accessibilityLabel: string; onPress: () => void };
  /** No space above: a tinted band brings its own. */
  isFlush?: boolean;
  /** Under the title's row; a paragraph or a note is drawn closer. */
  gap?: number;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={!isFlush && [styles.section, { backgroundColor: c.page }]}>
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

export function Chips({ names }: { names: readonly string[] }) {
  const c = useColors();
  return (
    <View style={styles.chips}>
      {names.map((name) => (
        <View key={name} style={[styles.chip, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.bodySmall, styles.chipWords, { color: c.ink }]}>{name}</Text>
        </View>
      ))}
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

/** An icon at the top of a tile and its words at the foot: a house rule, a thing the rent covers. */
export function IconTiles({ tiles, columns, isOnTint = false }: { tiles: readonly { icon: IconName; label: string }[]; columns: number; isOnTint?: boolean }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // Three across is too narrow for "Vegetarian" on a small phone or with large text.
  const isTight = width < 360 || fontScale > 1.15;
  return (
    <Grid
      items={tiles}
      columns={isTight ? Math.min(columns, 2) : columns}
      gap={8}
      render={({ icon, label }) => (
        <View style={[styles.tile, { backgroundColor: isOnTint ? c.page : c.tint }]}>
          <Icon name={icon} size={26} color={c.ink} />
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
        </View>
      )}
    />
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.control, borderCurve: 'continuous' },
  chipWords: { fontFamily: fonts.medium },
  row: { flexDirection: 'row' },
  cell: { flex: 1 },
  tile: {
    flexGrow: 1,
    minHeight: 100,
    padding: 14,
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  noted: { gap: 12 },
});
