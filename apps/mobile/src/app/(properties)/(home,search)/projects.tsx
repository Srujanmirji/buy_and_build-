import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { CityPicker } from '@/features/home/CityPicker';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { BrowseBuilders } from '@/features/projects/BrowseBuilders';
import { ProjectCardView } from '@/features/projects/ProjectCardView';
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
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const LOAD_MORE_ERROR = 'Couldn’t load more projects. Try again.';

/**
 * All new projects, with search and filters, opened from Home, Properties and
 * Search. It is in both tabs' stacks, so Back returns to the one it was opened
 * in, as from the builders beside it. The search lives in the route's parameters (project rule): `city` (a name, or
 * "all"; the chosen city when unsaid), `q`, `stage`, `bhk` and `builder`.
 */
export default function Projects() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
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
  const bleed = { left: pageEdge + insets.left, right: pageEdge + insets.right };
  const sides = { paddingLeft: bleed.left, paddingRight: bleed.right };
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
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        {...scrolling}
        data={items}
        keyExtractor={(project) => project.projectCode}
        renderItem={({ item }) => (
          <View style={sides}>
            <ProjectCardView project={item} />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={<PullToRefresh onRefresh={() => projects.refetch()} />}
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
                  style={[textStyles.title, { color: c.ink }]}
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
                    label="Show more"
                    variant="secondary"
                    isLoading={projects.isFetchingNextPage}
                    onPress={() => void projects.fetchNextPage()}
                  />
                </>
              ) : null}
              {items.length > 0 ? (
                <Text style={[textStyles.note, styles.footerError, { color: c.muted }]}>
                  {`${items.length} of ${total} ${total === 1 ? 'project' : 'projects'}`}
                </Text>
              ) : null}
              <View style={styles.builders}>
                <BrowseBuilders city={filters.city} bleed={bleed} />
              </View>
            </View>
          )
        }
      />
      <StatusBarCover isShown={isScrolled} />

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

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  summary: { paddingTop: 16, paddingBottom: 10, gap: 4 },
  gap: { height: 12 },
  footer: { gap: 8, marginTop: 12 },
  footerError: { textAlign: 'center' },
  builders: { marginTop: 12 },
});
