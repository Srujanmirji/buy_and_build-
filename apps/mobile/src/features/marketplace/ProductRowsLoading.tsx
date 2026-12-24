import { StyleSheet, View } from 'react-native';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const ROWS = [0, 1, 2, 3];

/** Material search while it loads: still blocks the size of the rows that are coming. */
export function ProductRowsLoading({ label }: { label: string }) {
  const c = useColors();
  const grey = { backgroundColor: c.surface };
  return (
    <View style={styles.list} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      {ROWS.map((row) => (
        <View key={row} style={styles.row}>
          <View style={[styles.photo, grey]} />
          <View style={styles.words}>
            <View style={[styles.line, styles.name, grey]} />
            <View style={[styles.line, styles.price, grey]} />
            <View style={[styles.line, styles.caption, grey]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  photo: { width: 144, height: 168, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flex: 1, gap: 10 },
  line: { borderRadius: radius.pill },
  name: { height: 14, width: '70%' },
  price: { height: 18, width: '85%' },
  caption: { height: 14, width: '60%' },
});
