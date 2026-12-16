import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { goToSection } from '@/features/navigation/goToSection';
import type { SectionId } from '@/features/navigation/sections';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

const TILES: readonly { section: SectionId; title: string; detail: string; icon: IconName }[] = [
  { section: 'properties', title: 'Properties', detail: 'Buy, rent, PG', icon: 'house' },
  { section: 'materials', title: 'Materials', detail: 'Sellers near you', icon: 'blocks' },
  { section: 'services', title: 'Services', detail: 'Trades near you', icon: 'wrench' },
];

/**
 * "One app for the whole build" (screen 1, IOS.md 0.4): the three sections.
 * Properties is where you are, so it is marked current and opens Discover;
 * the other two switch the tab bar. Three columns, or one when larger text
 * would not fit three across (DESIGN-AUDIT.md, Dynamic Type).
 */
export function SectionTiles({ isStacked, citySlug }: { isStacked: boolean; citySlug: string | null }) {
  const c = useColors();

  return (
    <View style={styles.section}>
      <Text style={[textStyles.section, { color: c.ink }]} accessibilityRole="header">
        One app for the whole build
      </Text>
      <View style={[styles.grid, isStacked && styles.stacked]}>
        {TILES.map((tile) => {
          const isCurrent = tile.section === 'properties';
          return (
            <Pressable
              key={tile.section}
              onPress={() =>
                isCurrent
                  ? router.push({ pathname: '/discover', params: citySlug ? { city: citySlug } : {} })
                  : goToSection('properties', tile.section)
              }
              accessibilityRole="button"
              accessibilityLabel={`${tile.title}, ${tile.detail}`}
              accessibilityState={{ selected: isCurrent }}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: pressed ? c.border : c.surfaceDim },
                isCurrent && { borderColor: c.actionText },
              ]}
            >
              <Icon name={tile.icon} size={26} color={c.actionText} />
              <Text
                style={[textStyles.headline, { color: c.ink }]}
                // One word per tile: shrink it on a narrow phone rather than break it mid-word.
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {tile.title}
              </Text>
              <Text style={[textStyles.caption, { color: c.muted }]}>{tile.detail}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  grid: { flexDirection: 'row', gap: 10 },
  stacked: { flexDirection: 'column' },
  tile: {
    flex: 1,
    minHeight: minTouch,
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    // Transparent until current, so the current tile's ring doesn't shift its content.
    borderWidth: 2,
    borderColor: 'transparent',
  },
});
