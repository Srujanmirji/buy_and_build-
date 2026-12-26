import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const DOORS = 4;

/** Home while its homes load: still blocks where the real things will be. The section header is the screen's. */
export function HomeLoading() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const block = (style: ViewStyle, color: string = c.raised) => (
    <View style={[styles.block, { backgroundColor: color }, style]} />
  );

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading homes"
      style={[styles.page, sides]}
    >
      {block(styles.search, c.page)}
      <Text style={[textStyles.pageTitle, styles.words, { color: c.ink }]}>Loading homes</Text>
      {block(styles.arch)}
      {block(styles.title)}
      <View style={styles.row}>
        {Array.from({ length: DOORS }, (_, index) => (
          <View key={index} style={[styles.door, { backgroundColor: c.raised }]} />
        ))}
      </View>
      {block(styles.title)}
      <View style={styles.row}>
        {[0, 1].map((index) => (
          <View key={index} style={[styles.card, { backgroundColor: c.page }]}>
            {block(styles.photo)}
            {block({ width: 80 * scale, height: 20, marginTop: 12 })}
            {block({ width: 120 * scale, height: 14, marginTop: 8 })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 14 },
  block: { maxWidth: '100%', borderRadius: radius.checkbox, borderCurve: 'continuous' },
  search: { height: 56, borderRadius: radius.pill },
  words: { marginTop: 24 },
  arch: {
    marginTop: 16,
    height: 300 * scale,
    borderRadius: radius.card,
    borderTopLeftRadius: 190 * scale,
    borderTopRightRadius: 190 * scale,
  },
  title: { marginTop: 24, width: 168, height: 24 },
  row: { marginTop: 12, flexDirection: 'row', gap: 10 },
  door: {
    flex: 1,
    height: 104 * scale,
    borderRadius: radius.control,
    borderTopLeftRadius: 60,
    borderTopRightRadius: 60,
  },
  card: {
    flex: 1,
    padding: 8,
    paddingBottom: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  photo: { height: 120 * scale, borderRadius: radius.control },
});
