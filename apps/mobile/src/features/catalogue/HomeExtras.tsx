import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { goToSection } from '@/features/navigation/goToSection';
import { CutOut } from '@/features/ui/CutOut';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { minTouch, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const STEPS = ['Compare prices from shops near you', 'Send an enquiry to the one you like', 'Settle the price with the shop directly'];
/** The pictures are drawn 170 and 128 wide; the foot of the tile cuts them off. */
const HOUSE_WIDTH = 170 * scale;
const HOUSE_HEIGHT = 94 * scale;
const ENGINEER_WIDTH = 128 * scale;
const ENGINEER_HEIGHT = 159 * scale;
/** How far the engineer stands below the tile's foot, and so the room the words leave for him. */
const SUNK = 34 * scale;
const PICTURE_ROOM = ENGINEER_HEIGHT - SUNK;

/** "How it works": the three steps from a price to a deal. */
export function HowItWorks() {
  const c = useColors();
  return (
    <View>
      <View style={styles.title}>
        <SectionTitle title="How it works" />
      </View>
      <View style={[styles.steps, { backgroundColor: c.page, borderColor: c.line }]}>
        {STEPS.map((step, index) => (
          <View key={step} accessible style={[styles.step, index > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
            <View style={[styles.number, { backgroundColor: c.materials }]}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{index + 1}</Text>
            </View>
            <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{step}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The way to the other two sections, at the foot of the Materials home. */
export function HomeOrHand() {
  const c = useColors();
  return (
    <View>
      <View style={styles.title}>
        <SectionTitle title="Need a home or a hand?" />
      </View>
      <View style={styles.tiles}>
        <Tile title="Homes" line="Buy or rent nearby" color={c.properties} onPress={() => goToSection('materials', 'properties')}>
          <View style={styles.house}>
            <CutOut name="houseCut" height={HOUSE_HEIGHT} />
          </View>
        </Tile>
        <Tile title="Services" line="Find a trade nearby" color={c.services} onPress={() => goToSection('materials', 'services')}>
          <View style={styles.engineer}>
            <CutOut name="engineerCut" height={ENGINEER_HEIGHT} />
          </View>
        </Tile>
      </View>
    </View>
  );
}

interface TileProps {
  title: string;
  line: string;
  color: string;
  onPress: () => void;
  children: ReactNode;
}

function Tile({ title, line, color, onPress, children }: TileProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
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
  title: { minHeight: minTouch, justifyContent: 'center' },
  steps: { marginTop: 8, paddingVertical: 6, paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  step: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  number: { minWidth: 36, minHeight: 36, borderRadius: radius.segment, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  tiles: { marginTop: 8, flexDirection: 'row', gap: 12 },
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
  house: { position: 'absolute', right: -34, bottom: 0, width: HOUSE_WIDTH },
  engineer: { position: 'absolute', right: 2, bottom: -SUNK, width: ENGINEER_WIDTH },
  pressed: { transform: [{ scale: 0.97 }] },
});
