import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { goToSection } from './goToSection';
import { SECTIONS, type SectionId } from './sections';

/**
 * Properties | Materials | Services, at the top of the Materials and Services
 * homes (DESIGN.md, Navigation). Choosing another section swaps the tab bar.
 *
 * Drawn in React Native for now. The design asks for the system segmented
 * control, which needs Expo UI (`@expo/ui`), a new dependency; that is task
 * 3.0 in IOS.md.
 */
export function SectionSwitch({ current }: { current: SectionId }) {
  const c = useColors();

  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: c.surfaceDim }]}>
      {SECTIONS.map((section) => {
        const isCurrent = section.id === current;
        return (
          <Pressable
            key={section.id}
            onPress={() => goToSection(current, section.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isCurrent }}
            style={[
              styles.segment,
              isCurrent && { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
            ]}
          >
            <Text style={[isCurrent ? textStyles.headline : textStyles.subheadline, styles.label, { color: isCurrent ? c.ink : c.muted }]}>
              {section.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: 2, gap: 2, borderRadius: radius.control, borderCurve: 'continuous' },
  segment: {
    flex: 1,
    minHeight: minTouch,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control - 2,
    borderCurve: 'continuous',
  },
  label: { textAlign: 'center' },
});
