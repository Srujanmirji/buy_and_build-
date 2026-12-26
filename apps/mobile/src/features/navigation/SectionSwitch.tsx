import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { PlainBag } from '@/features/ui/PlainBag';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { goToSection } from './goToSection';
import { SECTIONS, type SectionId } from './sections';

const MAX_LABEL_SCALE = 1.3;

const ART: Record<SectionId, ReactNode> = {
  properties: <CutOut name="house" height={46} />,
  materials: <PlainBag width={40} />,
  services: <CutOut name="worker" height={54} />,
};

/**
 * Properties | Materials | Services, as three picture tabs standing on the foot
 * of a section home's coloured top. The chosen one is the colour of the ground
 * under it, so it reads as the page's own tab. All three homes draw them in the
 * same place, so changing section reads as a crossfade.
 */
export function SectionSwitch({ current }: { current: SectionId }) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Section" style={styles.row}>
      {SECTIONS.map((section) => {
        const isSelected = section.id === current;
        return (
          <Pressable
            key={section.id}
            onPress={() => goToSection(current, section.id)}
            accessibilityRole="tab"
            accessibilityLabel={section.label}
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [styles.tab, { backgroundColor: isSelected ? c.surface : c.headerTab }, pressed && !isSelected && styles.pressed]}
          >
            {ART[section.id]}
            <Text
              style={[isSelected ? textStyles.buttonSmall : textStyles.labelSmall, { color: isSelected ? c.ink : c.onHeader }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={MAX_LABEL_SCALE}
            >
              {section.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // A hair over the ground below, or a seam shows between them.
  row: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: -1 },
  tab: {
    flex: 1,
    minHeight: 93,
    paddingHorizontal: 4,
    paddingTop: 6,
    paddingBottom: 9,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderTopLeftRadius: radius.tile,
    borderTopRightRadius: radius.tile,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  pressed: { opacity: 0.75 },
});
