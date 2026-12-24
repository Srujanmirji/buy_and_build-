import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dealSearch } from '@/features/estate/deals';
import { openSearch } from '@/features/estate/openSearch';
import { BUDGETS, PLOT_TYPES, type SearchFilters } from '@/features/estate/searchFilters';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Icon } from '@/features/ui/Icon';
import { PhotoTile } from '@/features/ui/PhotoTile';
import { PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The website's sale bands, in page 2's two-line words. */
const BUDGET_WORDS: Record<string, { top: string; label: string }> = {
  'under-50l': { top: 'Under', label: '₹50 L' },
  '50l-1cr': { top: '₹50 L to', label: '₹1 Cr' },
  '1cr-2.5cr': { top: '₹1 Cr to', label: '₹2.5 Cr' },
  '2.5cr-plus': { top: 'Over', label: '₹2.5 Cr' },
};

/** Drawn 200 by 260 and 160 by 124, so the two columns end level at any width. */
const TALL = 260 / 200;
const SHORT = 124 / 160;

/** "What kind of home?" and "By budget": ways into Search, for homes on sale in this city. */
export function HomeKinds({ cityName }: { cityName: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { purpose, filters } = dealSearch('buy', cityName);
  const open = (patch: Partial<SearchFilters>) => openSearch(purpose, { ...filters, ...patch });
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <>
      <View style={[styles.section, sides]}>
        <SectionTitle title="What kind of home?" action={{ onPress: () => router.push('/discover') }} />
        <View style={styles.tiles}>
          <View style={styles.wide}>
            <PhotoTile photo={PICTURES.villa} label="Villas and houses" ratio={TALL} onPress={() => open({ propertyTypes: ['villa', 'independent_house'] })} />
          </View>
          <View style={styles.narrow}>
            <PhotoTile photo={PICTURES.apartment} label="Apartments" ratio={SHORT} onPress={() => open({ propertyTypes: ['apartment'] })} />
            <PhotoTile photo={PICTURES.plot} label="Plots" ratio={SHORT} onPress={() => open({ propertyTypes: PLOT_TYPES })} />
          </View>
        </View>
        <Pressable
          onPress={() => open({ propertyTypes: ['builder_floor'] })}
          accessibilityRole="button"
          accessibilityLabel="Builder floors"
          style={({ pressed }) => [styles.floors, { backgroundColor: c.page, borderColor: c.line }, pressed && styles.pressed]}
        >
          <Icon name="floors" size={26} color={c.ink} />
          <Text style={[textStyles.labelSmall, styles.floorsWords, { color: c.ink }]}>Builder floors</Text>
          <Icon name="chevronRight" size={20} color={c.ink} />
        </Pressable>
      </View>

      <View style={[styles.section, sides]}>
        <View style={styles.titleRow}>
          <SectionTitle title="By budget" />
        </View>
        <View style={styles.bars}>
          <BudgetBars
            bars={BUDGETS[purpose].map((band) => ({
              ...(BUDGET_WORDS[band.id] ?? { label: band.label }),
              onPress: () => open({ budget: band.id }),
            }))}
          />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 36 },
  // As tall as a title with "See all" beside it, as drawn.
  titleRow: { minHeight: minTouch, justifyContent: 'center' },
  tiles: { marginTop: 8, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  wide: { flex: 1.25 },
  narrow: { flex: 1, gap: 12 },
  floors: {
    marginTop: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  floorsWords: { flex: 1 },
  bars: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
