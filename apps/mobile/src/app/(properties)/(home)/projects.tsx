import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  AccessibilityInfo,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { CityPicker } from '@/features/home/CityPicker';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { BrowseBuilders } from '@/features/projects/BrowseBuilders';
import { ProjectCardView } from '@/features/projects/ProjectCardView';
import { ProjectHalfCard } from '@/features/projects/ProjectHalfCard';
import { ProjectListHeader } from '@/features/projects/ProjectListHeader';
import {
  countTitle,
  projectFilters,
  projectListParams,
  type ProjectFilters,
} from '@/features/projects/projectSearch';
import { useProjectPages } from '@/features/projects/useProjects';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, refreshColors, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const LOAD_MORE_ERROR = 'Couldn’t load more projects. Try again.';

/**
 * All new projects, with search and filters, opened by "See all" on Home. The
 * search lives in the route's parameters (project rule): `city` (a name, or
 * "all"; the chosen city when unsaid), `q`, `stage`, `bhk` and `builder`.
 */
export default function Projects() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const { fontScale } = useWindowDimensions();
  const params = useLocalSearchParams();
  // Not handed the address's city: looking at a list must not change the city Home is about.
  const { city, isReady, choose } = useCity();
  const filters = projectFilters(params, city.name);
  const projects = useProjectPages(
    filters,
    isReady || Boolean(params.city) || Boolean(filters.builder),
  );
  const { isScrolled, scrolling } = useScrolled();
  const [isPickingCity, setPickingCity] = useState(false);

  const items = projects.data?.items ?? [];
  const total = projects.data?.total ?? 0;
  const builderName = filters.builder ? items[0]?.builderName : undefined;
  // One large card, then two to a row; large text gets a card to itself.
  const perRow = fontScale > stackFromScale ? 1 : 2;
  const rows = [items.slice(0, 1), ...chunk(items.slice(1), perRow)].filter(
    (row) => row.length > 0,
  );
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isNarrowed = Boolean(filters.q || filters.stage || filters.bedrooms || filters.builder);

  const { isFetchNextPageError, errorUpdateCount } = projects;
  useEffect(() => {
    if (isFetchNextPageError) AccessibilityInfo.announceForAccessibility(LOAD_MORE_ERROR);
  }, [isFetchNextPageError, errorUpdateCount]);

  const show = (change: {
    city?: string;
    q?: string;
    stage?: string;
    bhk?: string;
    builder?: string;
  }) => router.setParams(change);
  const clearFilters = () =>
    show({ q: undefined, stage: undefined, bhk: undefined, builder: undefined });

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        {...scrolling}
        data={rows}
        keyExtractor={(row) => row.map((project) => project.projectCode).join()}
        renderItem={({ item, index }) => (
          <View style={[styles.row, sides]}>
            {index === 0 ? (
              <View style={styles.cell}>
                {item[0] ? <ProjectCardView project={item[0]} isWide /> : null}
              </View>
            ) : (
              Array.from({ length: perRow }, (_, column) => (
                <View key={column} style={styles.cell}>
                  {item[column] ? <ProjectHalfCard project={item[column]} /> : null}
                </View>
              ))
            )}
          </View>
        )}
        ItemSeparatorComponent={Gap}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={projects.isRefetching}
            onRefresh={() => void projects.refetch()}
          />
        }
        ListHeaderComponent={
          <>
            <ProjectListHeader
              filters={filters}
              onChange={show}
              onPickCity={() => setPickingCity(true)}
            />
            <View style={[styles.summary, sides]}>
              {total > 0 ? (
                <Text
                  style={[textStyles.titleSmall, { color: c.ink }]}
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                >
                  {countTitle(total, filters, builderName)}
                </Text>
              ) : null}
              {filters.builder ? (
                <TextLink label="Show all builders" onPress={() => show({ builder: undefined })} />
              ) : null}
              {projects.isRefetchError && total > 0 ? (
                <RefreshError
                  message={projects.error.message}
                  onRetry={() => void projects.refetch()}
                />
              ) : null}
            </View>
          </>
        }
        ListEmptyComponent={
          projects.isPending ? (
            <View style={sides}>
              <LoadingSkeleton label="Loading projects" variant="full" count={2} />
            </View>
          ) : projects.data === undefined ? (
            <LoadFailed
              error={projects.error}
              title="Couldn’t load projects"
              onRetry={() => void projects.refetch()}
            />
          ) : (
            <NoProjects
              filters={filters}
              isNarrowed={isNarrowed}
              onClear={clearFilters}
              onEveryCity={() => show({ city: projectListParams('').city })}
              onPickCity={() => setPickingCity(true)}
            />
          )
        }
        ListFooterComponent={
          projects.data === undefined ? null : (
            <View style={[styles.footer, sides]}>
              {projects.hasNextPage ? (
                <>
                  {isFetchNextPageError ? (
                    <Text style={[textStyles.caption, styles.footerError, { color: c.danger }]}>
                      {LOAD_MORE_ERROR}
                    </Text>
                  ) : null}
                  <Button
                    label="Load more"
                    variant="secondary"
                    isLoading={projects.isFetchingNextPage}
                    onPress={() => void projects.fetchNextPage()}
                  />
                </>
              ) : null}
              <BrowseBuilders />
            </View>
          )
        }
      />
      <StatusBarCover isShown={isScrolled} tone="properties" />

      <CityPicker
        isVisible={isPickingCity}
        chosen={city}
        onChoose={(next) => {
          setPickingCity(false);
          choose(next);
          show(projectListParams(next.name));
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

/** Nothing to show: say whether the filters did it, and give the way on. */
function NoProjects({
  filters,
  isNarrowed,
  onClear,
  onEveryCity,
  onPickCity,
}: {
  filters: ProjectFilters;
  isNarrowed: boolean;
  onClear: () => void;
  onEveryCity: () => void;
  onPickCity: () => void;
}) {
  const another = { label: 'Choose another city', onPress: onPickCity };
  if (isNarrowed) {
    return (
      <ScreenState
        kind="empty"
        icon="search"
        title="No projects match"
        message="Try another city or stage, or clear the filters."
        action={{ label: 'Clear filters', onPress: onClear }}
        secondaryAction={another}
      />
    );
  }
  return (
    <ScreenState
      kind="empty"
      icon="floors"
      title={filters.city ? `No new projects in ${filters.city} yet` : 'No new projects yet'}
      message="Builders post projects here after our team approves them."
      action={
        filters.city
          ? { label: 'See all cities', onPress: onEveryCity }
          : { label: 'Browse properties', onPress: () => router.push('/discover') }
      }
      secondaryAction={another}
    />
  );
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  summary: { paddingTop: 24, paddingBottom: 12, gap: 4 },
  row: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1 },
  gap: { height: 10 },
  footer: { gap: 8, marginTop: 12 },
  footerError: { textAlign: 'center' },
});
