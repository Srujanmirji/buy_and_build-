import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CategoryPicture } from './CategoryPicture';
import type { ShownCategory } from './categoryList';

/** Narrower than this for the size of the text, three to a row would break a word in two. */
const THREE_FROM = 300;

/** Groups of material three to a row, or two in large text: a picture on a white card with the name under it. */
export function GroupTiles({ groups, onOpen }: { groups: readonly ShownCategory[]; onOpen: (slug: string) => void }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale < THREE_FROM ? 2 : 3;
  const rows = Array.from({ length: Math.ceil(groups.length / columns) }, (_, row) => groups.slice(row * columns, (row + 1) * columns));
  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0]?.slug} style={styles.row}>
          {row.map(({ slug, name }) => (
            <Pressable
              key={slug}
              onPress={() => onOpen(slug)}
              accessibilityRole="button"
              accessibilityLabel={name}
              style={({ pressed }) => [styles.tile, { backgroundColor: c.page }, pressed && styles.pressed]}
            >
              <View style={styles.picture}>
                <CategoryPicture slug={slug} />
              </View>
              <Text style={[textStyles.labelSmall, styles.name, { color: c.ink }]}>{name}</Text>
            </Pressable>
          ))}
          {Array.from({ length: columns - row.length }, (_, spare) => (
            <View key={spare} style={styles.spare} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  // The tile's own padding: without it the row's real tiles come out wider than the rows above.
  spare: { flex: 1, padding: 8 },
  picture: { height: 84 * scale, overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  name: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
