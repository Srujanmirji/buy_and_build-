import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { goToSection } from '@/features/navigation/goToSection';
import { CutOut } from '@/features/ui/CutOut';
import { PlainBag } from '@/features/ui/PlainBag';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** "Need materials or a home?": the other two sections, each in its colour. */
export function HomeTiles() {
  const c = useColors();
  return (
    <View style={styles.row}>
      <Tile section="materials" title="Materials" line="Compare shop prices" color={c.materials}>
        <View style={styles.bag}>
          <PlainBag width={92 * scale} />
        </View>
      </Tile>
      <Tile section="properties" title="Homes" line="Buy or rent nearby" color={c.properties}>
        <View style={styles.house}>
          <CutOut name="houseCut" height={95 * scale} />
        </View>
      </Tile>
    </View>
  );
}

interface TileProps {
  section: 'materials' | 'properties';
  title: string;
  line: string;
  color: string;
  children: ReactNode;
}

function Tile({ section, title, line, color, children }: TileProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => goToSection('services', section)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${line}`}
      style={({ pressed }) => [styles.tile, { backgroundColor: color }, pressed && styles.pressed]}
    >
      {children}
      <Text style={[textStyles.heading, { color: c.ink }]}>{title}</Text>
      <Text style={[textStyles.note, { color: c.ink }]}>{line}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    minHeight: 196 * scale,
    padding: 16,
    // The words keep clear of the picture: large text makes the tile taller.
    paddingBottom: 100 * scale,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  // Both stand past the tile's edge, which cuts them off.
  bag: { position: 'absolute', right: 12, bottom: -34 * scale },
  house: { position: 'absolute', right: -34 * scale, bottom: 0, width: 170 * scale },
  pressed: { transform: [{ scale: 0.97 }] },
});
