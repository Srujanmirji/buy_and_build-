import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HOME_TILES } from './tradeLayout';

/** Services' Home while its first businesses are coming: still blocks where the real things will be. */
export function ServicesLoading() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const tile = { backgroundColor: c.raised };

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading services">
      <View style={[styles.green, { backgroundColor: c.services }]}>
        <View style={sides}>
          <Text style={[textStyles.pageTitle, { color: c.ink }]}>Loading services</Text>
          <View style={[styles.search, { backgroundColor: c.page }]} />
        </View>
        <View style={styles.people}>
          <View style={[styles.arch, styles.left, { backgroundColor: c.servicesPale }]} />
          <View style={[styles.arch, styles.right, { backgroundColor: c.servicesPale }]} />
        </View>
      </View>
      <View style={sides}>
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <View style={[styles.link, { backgroundColor: c.servicesPale }]} />
          <View style={[styles.link, { backgroundColor: c.servicesPale }]} />
        </View>
        <View style={[styles.title, tile]} />
        <View style={styles.columns}>
          {HOME_TILES.map((column) => (
            <View key={column[0].trade} style={styles.column}>
              {column.map(({ trade, height }) => (
                <View key={trade} style={[styles.tile, tile, { height: height * scale }]}>
                  <View style={[styles.label, { backgroundColor: c.page }]} />
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  green: { paddingTop: 22 },
  search: { marginTop: 18, height: 56, borderRadius: radius.tile, borderCurve: 'continuous' },
  people: { height: 286 * scale },
  arch: {
    position: 'absolute',
    bottom: 0,
    width: 150 * scale,
    // On the green this gives the drawn mint, stronger than `servicesPale` itself.
    opacity: 0.82,
    borderTopLeftRadius: radius.pill,
    borderTopRightRadius: radius.pill,
  },
  left: { left: 38 * scale, height: 210 * scale },
  right: { right: 34 * scale, height: 240 * scale },
  card: {
    marginTop: -46,
    padding: 8,
    flexDirection: 'row',
    gap: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  link: { flex: 1, height: 60, borderRadius: radius.segment, borderCurve: 'continuous' },
  title: { width: 150, height: 24, marginTop: 44, borderRadius: radius.checkbox },
  columns: { marginTop: 20, flexDirection: 'row', gap: 12 },
  column: { flex: 1, gap: 12 },
  tile: {
    justifyContent: 'flex-end',
    padding: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  label: { width: 92, height: 34, borderRadius: radius.segment },
});
