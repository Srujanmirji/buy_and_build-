import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const ROUNDS = [0, 1, 2];
const CARDS = [0, 1, 2];

/** Services' Home while its first businesses are coming: still blocks where the real things will be. */
export function ServicesLoading() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const grey = { backgroundColor: c.raised };
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading services"
      style={[
        styles.all,
        { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
      ]}
    >
      <Text style={[textStyles.display, { color: c.ink }]}>Finding people</Text>
      <View style={styles.rounds}>
        {ROUNDS.map((round) => (
          <View key={round} style={styles.person}>
            <View style={[styles.round, grey]} />
            <View style={[styles.line, styles.name, grey]} />
            <View style={[styles.line, styles.trade, grey]} />
          </View>
        ))}
      </View>
      {CARDS.map((card) => (
        <View key={card} style={[styles.card, { backgroundColor: c.page }]}>
          <View style={[styles.photo, grey]} />
          <View style={styles.words}>
            <View style={[styles.line, styles.wide, grey]} />
            <View style={[styles.line, styles.name, grey]} />
          </View>
          <View style={[styles.pill, grey]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { paddingTop: 14, gap: 12 },
  rounds: { flexDirection: 'row', gap: 14, marginBottom: 8, overflow: 'hidden' },
  person: { alignItems: 'center', gap: 8 },
  round: { width: 118 * scale, height: 118 * scale, borderRadius: radius.pill },
  line: { height: 12, borderRadius: radius.pill },
  name: { width: 84 },
  trade: { width: 56 },
  wide: { width: '90%' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  photo: {
    width: 84 * scale,
    height: 92 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1, justifyContent: 'center', gap: 10 },
  pill: { width: 104, height: 48, borderRadius: radius.pill },
});
