import { ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categoryGroups } from '@/features/catalogue/categoryGroups';
import { orderCategories } from '@/features/catalogue/categoryList';
import { CategorySections } from '@/features/catalogue/CategorySections';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { productCount } from '@/features/catalogue/materialFilters';
import { TintCard } from '@/features/catalogue/TintCard';
import { useCategories, useFacets } from '@/features/catalogue/useCatalogue';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const open = (slug: string) => openMaterialSearch('categories', { category: slug });

/** Every category of material, as pictures in the drawn groups. */
export default function Categories() {
  const c = useColors();
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const { data, error, isPending, refetch } = useCategories();
  const listed = orderCategories(data ?? []);
  const counts = useFacets({ q: '', category: null }, true).data?.categories;
  const groupCount = `${listed.length} ${listed.length === 1 ? 'group' : 'groups'}`;
  const totals = counts
    ? `${productCount(counts.reduce((sum, each) => sum + each.count, 0))} in ${groupCount}`
    : groupCount;
  const nameOf = (slug: string) => listed.find((each) => each.slug === slug)?.name ?? slug;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const content = () => {
    if (isPending) {
      return (
        <View style={[styles.loading, sides]} accessible accessibilityRole="progressbar" accessibilityLabel="Loading groups">
          <View style={[styles.line, { backgroundColor: c.raised }]} />
          <View style={styles.pair}>
            <View style={[styles.tile, { backgroundColor: c.tint }]} />
            <View style={[styles.tile, { backgroundColor: c.tint }]} />
          </View>
          <View style={[styles.line, { backgroundColor: c.raised }]} />
          {[0, 1].map((row) => (
            <View key={row} style={styles.pair}>
              <View style={[styles.small, { backgroundColor: c.page }]} />
              <View style={[styles.small, { backgroundColor: c.page }]} />
            </View>
          ))}
        </View>
      );
    }
    if (error && !data)
      return (
        <LoadProblem
          error={error}
          title="Couldn’t load categories"
          onRetry={() => void refetch()}
        />
      );
    if (listed.length === 0) {
      return (
        <ScreenState
          kind="empty"
          title="Nothing here yet"
          message="No categories are listed yet."
        />
      );
    }
    return (
      <View style={[styles.groups, sides]}>
        <CategorySections
          groups={categoryGroups(listed)}
          nameOf={nameOf}
          countOf={(slug) => counts?.find((each) => each.slug === slug)?.count}
          onOpen={open}
        />
        {MATERIALS_ORDERING ? null : (
          <TintCard
            title="Not sure what you need?"
            detail="Ask a shop near you."
            action={{ label: 'See shops', onPress: () => router.push('/shops') }}
          />
        )}
      </View>
    );
  };

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader title="Groups" subtitle={listed.length > 0 ? totals : undefined}>
          <SearchPill
            placeholder="Cement, steel, tiles"
            onPress={() => openMaterialSearch('categories', { isTyping: true })}
          />
        </ScreenHeader>
        {content()}
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  loading: { paddingTop: 20, gap: 12 },
  line: { width: 140, height: 18, borderRadius: radius.pill },
  pair: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, height: 198, borderRadius: radius.card, borderCurve: 'continuous' },
  small: { flex: 1, height: 118, borderRadius: radius.card, borderCurve: 'continuous' },
  groups: { paddingTop: 20, gap: 20 },
});
