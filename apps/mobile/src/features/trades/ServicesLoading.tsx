import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Services' Home while its first business is coming (the Loading design): under the `SectionHeader`, laid out as `PhotoHero` will be so nothing moves. */
export function ServicesLoading() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const words = { backgroundColor: c.raised };
  return (
    <View>
      <View style={[styles.photo, { height: Math.round((width * 456) / 412), backgroundColor: c.surface }]} />
      <View style={[styles.edges, { minHeight: Math.round((width * 476) / 412) }]} />
      <View style={styles.edges} accessible accessibilityRole="progressbar" accessibilityLabel="Loading businesses">
        <View style={[styles.bar, styles.title, words]} />
        <Text style={[textStyles.heading, styles.label, { color: c.ink }]}>Loading businesses</Text>
        <View style={[styles.bar, styles.detail, words]} />
        <View style={[styles.bar, styles.button, { backgroundColor: c.surface }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0 },
  edges: { paddingHorizontal: pageEdge },
  bar: { borderRadius: radius.pill },
  title: { width: 172, height: 40, marginTop: 6 },
  label: { marginTop: 12 },
  detail: { width: 208, height: 14, marginTop: 7 },
  button: { height: 56, marginTop: 25 },
});
