import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { goToSection } from '@/features/navigation/goToSection';
import { CutOut } from '@/features/ui/CutOut';
import { PlainBag } from '@/features/ui/PlainBag';
import { toneColors } from '@/features/ui/tone';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const BAG_WIDTH = 92 * scale;
/** The engineer is 128 wide as drawn; the picture is 480 by 595. */
const ENGINEER_WIDTH = 128 * scale;
const ENGINEER_HEIGHT = 159 * scale;
/** How far the pictures stand below the tile's foot, and so how much of the engineer shows. */
const SUNK = 34;
const PICTURE_ROOM = ENGINEER_HEIGHT - SUNK;

/** Materials and Services side by side, each in its colour: strong on Home, pale on Not found. */
export function SectionTiles({ isPale = false }: { isPale?: boolean }) {
  return (
    <View style={styles.row}>
      <Tile section="materials" title="Materials" line="Compare shop prices" isPale={isPale}>
        <View style={styles.bag}>
          <PlainBag width={BAG_WIDTH} />
        </View>
      </Tile>
      <Tile section="services" title="Services" line="Find a trade nearby" isPale={isPale}>
        <View style={styles.engineer}>
          <CutOut name="engineerCut" height={ENGINEER_HEIGHT} />
        </View>
      </Tile>
    </View>
  );
}

interface TileProps {
  section: 'materials' | 'services';
  title: string;
  line: string;
  isPale: boolean;
  children: ReactNode;
}

function Tile({ section, title, line, isPale, children }: TileProps) {
  const c = useColors();
  const { tintStrong: fill, tint: pale } = toneColors(section);
  return (
    <Pressable
      onPress={() => goToSection('properties', section)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${line}`}
      style={({ pressed }) => [styles.tile, { backgroundColor: isPale ? pale : fill }, pressed && styles.pressed]}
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
    paddingBottom: PICTURE_ROOM,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  // The pictures stand below the tile's foot, which cuts them off.
  bag: { position: 'absolute', right: 12, bottom: -SUNK },
  engineer: { position: 'absolute', right: 2, bottom: -SUNK, width: ENGINEER_WIDTH },
  pressed: { transform: [{ scale: 0.97 }] },
});
