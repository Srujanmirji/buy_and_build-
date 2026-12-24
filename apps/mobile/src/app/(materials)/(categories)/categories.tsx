import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { orderCategories, type ShownCategory } from '@/features/catalogue/categoryList';
import { CATEGORY_PHOTOS } from '@/features/catalogue/categoryPhotos';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { useCategories } from '@/features/catalogue/useCatalogue';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { Photo } from '@/features/ui/Photo';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const open = (slug: string) => openMaterialSearch('categories', { category: slug });

/** Every category of material: the first as a large photo, then rows, some with a photo of their own. */
export default function Categories() {
  const tabSpace = useTabBarSpace();
  const { data, error, isPending, refetch } = useCategories();
  const [lead, ...rest] = orderCategories(data ?? []);

  return (
    <>
      <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader title="Categories" />
        {isPending ? (
          <View style={styles.list}>
            <LoadingSkeleton label="Loading categories" variant="full" count={2} />
          </View>
        ) : error && !data ? (
          <LoadProblem error={error} title="Couldn’t load categories" onRetry={() => void refetch()} />
        ) : lead ? (
          <View style={styles.list}>
            <LeadCategory category={lead} />
            {rest.map((category, index) => (
              <CategoryRow key={category.slug} category={category} before={rest[index - 1]} />
            ))}
          </View>
        ) : (
          <ScreenState kind="empty" title="Nothing here yet" message="No categories are listed yet." />
        )}
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

function LeadCategory({ category }: { category: ShownCategory }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => open(category.slug)}
      accessibilityRole="button"
      accessibilityLabel={category.name}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <View style={styles.leadPhoto}>
        <Photo source={CATEGORY_PHOTOS[category.slug] ?? null} iconSize={40} />
      </View>
      <Text style={[textStyles.title, styles.leadName, { color: c.ink }]}>{category.name}</Text>
    </Pressable>
  );
}

/** A row, with the extra space the design leaves where rows with photos meet rows without. */
function CategoryRow({ category, before }: { category: ShownCategory; before: ShownCategory | undefined }) {
  const photo = CATEGORY_PHOTOS[category.slug];
  const isNewGroup = before && Boolean(CATEGORY_PHOTOS[before.slug]) !== Boolean(photo);
  return (
    <View style={[!photo && styles.plainRow, !before && styles.afterLead, isNewGroup && styles.newGroup]}>
      <DisclosureRow title={category.name} size="large" photo={photo} onPress={() => open(category.slug)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  // The design's 16, and the 7 its 48 high title row leaves under the words.
  list: { paddingHorizontal: pageEdge, paddingTop: 16 },
  leadPhoto: { aspectRatio: 372 / 272, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  leadName: { marginTop: 16 },
  pressed: { opacity: 0.75 },
  afterLead: { marginTop: 28 },
  newGroup: { marginTop: 12 },
  plainRow: { minHeight: 64, justifyContent: 'center' },
});
