import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CutOut } from '@/features/ui/CutOut';
import { HouseShape } from '@/features/ui/HouseShape';
import { PlainBag } from '@/features/ui/PlainBag';
import { toneColors } from '@/features/ui/tone';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { goToSection } from './goToSection';
import { SECTIONS, type SectionId } from './sections';

const TAB_HEIGHT = 112;
const ROOF = 30;
/** The house is drawn this much deeper than its tab, so its floor line never shows. */
const SKIRT = 6;
const GAP = 8;
const LABEL_LINE = 20;
const MAX_LABEL_SCALE = 1.3;

const ART: Record<SectionId, ReactNode> = {
  properties: <CutOut name="house" height={44} />,
  materials: <PlainBag width={37} />,
  services: <CutOut name="worker" height={52} />,
};

/**
 * Properties | Materials | Services, as three houses at the top of each
 * section's home. The chosen one is its section's colour, which the screen
 * carries on below. All three homes draw them in the same place, so changing
 * section reads as a crossfade.
 */
export function SectionSwitch({ current }: { current: SectionId }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // Guessed from the screen for the first frame, then measured.
  const [rowWidth, setRowWidth] = useState(width - 2 * pageEdge - insets.left - insets.right);
  const tabWidth = (rowWidth - 2 * GAP) / SECTIONS.length;
  const height = TAB_HEIGHT + LABEL_LINE * (Math.min(fontScale, MAX_LABEL_SCALE) - 1);

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Section"
      style={styles.row}
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
    >
      {SECTIONS.map((section) => {
        const isSelected = section.id === current;
        const fill = isSelected ? toneColors(section.id).fill : c.page;
        return (
          <Pressable
            key={section.id}
            onPress={() => goToSection(current, section.id)}
            accessibilityRole="tab"
            accessibilityLabel={section.label}
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [styles.tab, { height }, pressed && styles.pressed]}
          >
            <View style={styles.shape}>
              <HouseShape
                width={tabWidth}
                height={height + SKIRT}
                roof={ROOF}
                fill={fill}
                stroke={isSelected ? fill : c.line}
                strokeWidth={1.5}
              />
            </View>
            <View style={[styles.content, isSelected && styles.selected]}>
              {ART[section.id]}
              <Text
                style={[isSelected ? textStyles.labelSmall : textStyles.bodySmall, { color: c.ink }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={MAX_LABEL_SCALE}
              >
                {section.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // A hair over the coloured area below, or a seam shows between them.
  row: { flexDirection: 'row', gap: GAP, marginBottom: -1 },
  tab: { flex: 1, overflow: 'hidden' },
  shape: { position: 'absolute', top: 0, left: 0, pointerEvents: 'none' },
  content: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingBottom: 8 },
  selected: { paddingBottom: 6 },
  pressed: { opacity: 0.75 },
});
