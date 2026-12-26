import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Fact, HeadlineTile } from './detailModel';

const ICONS: Record<string, IconName> = { Bedrooms: 'bed', Bedroom: 'bed', Bathrooms: 'bath', Bathroom: 'bath', 'Square feet': 'area', 'Built-up area': 'area', 'Plot area': 'area' };

/** The figures under the price, three to a row, and a rental's deposit and maintenance after them. */
export function HeadlineTiles({ tiles, money }: { tiles: readonly HeadlineTile[]; money: readonly Fact[] }) {
  const c = useColors();
  const facts = [...tiles, ...money];
  if (facts.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      {facts.map(({ label, value }) => (
        <View key={label} style={styles.fact} accessible accessibilityLabel={`${label}, ${value}`}>
          <Icon name={ICONS[label] ?? (money.some((fact) => fact.label === label) ? 'rupee' : 'info')} size={24} color={c.ink} />
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{value}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 12, padding: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  fact: { flexGrow: 1, flexBasis: '27%', minWidth: 92, gap: 2 },
});
