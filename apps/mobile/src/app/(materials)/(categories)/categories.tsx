import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categoryGroups } from '@/features/catalogue/categoryGroups';
import { orderCategories } from '@/features/catalogue/categoryList';
import { CategorySections } from '@/features/catalogue/CategorySections';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { useCategories } from '@/features/catalogue/useCatalogue';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge } from '@/lib/theme';

const open = (slug: string) => openMaterialSearch('categories', { category: slug });

/** Every category of material, as pictures in the drawn groups. */
export default function Categories() {
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const { data, error, isPending, refetch } = useCategories();
  const listed = orderCategories(data ?? []);
  const nameOf = (slug: string) => listed.find((each) => each.slug === slug)?.name ?? slug;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const content = () => {
    if (isPending) {
      return (
        <View style={[styles.loading, sides]}>
          <LoadingSkeleton label="Loading categories" variant="full" count={2} />
        </View>
      );
    }
    if (error && !data) return <LoadProblem error={error} title="Couldn’t load categories" onRetry={() => void refetch()} />;
    if (listed.length === 0) {
      return <ScreenState kind="empty" tone="materials" title="Nothing here yet" message="No categories are listed yet." />;
    }
    return (
      <View style={sides}>
        <CategorySections groups={categoryGroups(listed)} nameOf={nameOf} onOpen={open} />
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
        <ScreenHeader title="Categories" tone="materials" top={12} />
        {content()}
      </ScrollView>
      <StatusBarCover tone="materials" />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  loading: { paddingTop: 32 },
});
