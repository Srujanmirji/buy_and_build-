import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CategoryPicture } from './CategoryPicture';
import type { ShownCategory } from './categoryList';

const COLUMNS = 3;

/** Groups of material three to a row: a picture on a white card with the name under it. */
export function GroupTiles({ groups, onOpen }: { groups: readonly ShownCategory[]; onOpen: (slug: string) => void }) {
  const c = useColors();
  const rows = Array.from({ length: Math.ceil(groups.length / COLUMNS) }, (_, row) => groups.slice(row * COLUMNS, (row + 1) * COLUMNS));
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
          {Array.from({ length: COLUMNS - row.length }, (_, spare) => (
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
  spare: { flex: 1 },
  picture: { height: 84 * scale, overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  name: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
