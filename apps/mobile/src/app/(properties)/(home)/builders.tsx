import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { CityPicker } from '@/features/home/CityPicker';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { BuilderLead, BuilderRow } from '@/features/projects/BuilderCards';
import { BuilderListHeader } from '@/features/projects/BuilderListHeader';
import { builderFilters } from '@/features/projects/builderSearch';
import { useBuilderPages } from '@/features/projects/useBuilders';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const LOAD_MORE_ERROR = 'Couldn’t load more builders. Try again.';

/**
 * Every builder with a live project. The search lives in the route's parameters
 * (project rule): `q`, `city` and `verified`.
 */
export default function Builders() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const filters = builderFilters(useLocalSearchParams());
  const builders = useBuilderPages(filters);
  const { isScrolled, scrolling } = useScrolled();
  const [isPickingCity, setPickingCity] = useState(false);

  const items = builders.data?.items ?? [];
  const total = builders.data?.total ?? 0;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isNarrowed = Boolean(filters.q || filters.city || filters.isVerifiedOnly);

  const { isFetchNextPageError, errorUpdateCount } = builders;
  useEffect(() => {
    if (isFetchNextPageError) AccessibilityInfo.announceForAccessibility(LOAD_MORE_ERROR);
  }, [isFetchNextPageError, errorUpdateCount]);

  const show = (change: { q?: string; city?: string; verified?: string }) =>
    router.setParams(change);

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false, title: 'Builders' }} />
      <FlatList
        {...scrolling}
        data={items}
        keyExtractor={(builder) => builder.slug}
        renderItem={({ item, index }) => (
          <View style={sides}>
            {index === 0 ? (
              <View style={styles.lead}>
                <BuilderLead builder={item} />
              </View>
            ) : (
              <BuilderRow
                builder={item}
                isFirst={index === 1}
                isLast={index === items.length - 1}
              />
            )}
          </View>
        )}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={builders.isRefetching && !builders.isFetchingNextPage}
            onRefresh={() => void builders.refetch()}
          />
        }
        ListHeaderComponent={
          <>
            <BuilderListHeader
              filters={filters}
              onChange={show}
              onPickCity={() => setPickingCity(true)}
            />
            <View style={[styles.summary, sides]}>
              {total > 0 ? (
                <>
                  <Text
                    style={[textStyles.titleSmall, { color: c.ink }]}
                    accessibilityRole="header"
                    accessibilityLiveRegion="polite"
                  >
                    {total === 1 ? '1 builder' : `${total} builders`}
                  </Text>
                  <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                    A verified badge means our team has seen their registration documents.
                  </Text>
                </>
              ) : null}
              {builders.isRefetchError && total > 0 ? (
                <RefreshError
                  message={builders.error.message}
                  onRetry={() => void builders.refetch()}
                />
              ) : null}
            </View>
          </>
        }
        ListEmptyComponent={
          builders.isPending ? (
            <View style={sides}>
              <LoadingSkeleton label="Loading builders" variant="row" count={4} />
            </View>
          ) : builders.data === undefined ? (
            <LoadFailed
              error={builders.error}
              title="Couldn’t load builders"
              tone="properties"
              onRetry={() => void builders.refetch()}
            />
          ) : isNarrowed ? (
            <ScreenState
              kind="empty"
              icon="search"
              title="No builders match this search"
              message="Try another name or city, or clear the filters."
              action={{
                label: 'Clear filters',
                onPress: () => show({ q: undefined, city: undefined, verified: undefined }),
              }}
            />
          ) : (
            <ScreenState
              kind="empty"
              icon="building"
              title="No builders listed yet"
              message="A builder appears here once our team approves their first project."
              action={{ label: 'See all projects', onPress: () => router.push('/projects') }}
            />
          )
        }
        ListFooterComponent={
          builders.hasNextPage ? (
            <View style={[styles.footer, sides]}>
              {isFetchNextPageError ? (
                <Text style={[textStyles.caption, styles.footerError, { color: c.danger }]}>
                  {LOAD_MORE_ERROR}
                </Text>
              ) : null}
              <Button
                label="Load more"
                variant="secondary"
                isLoading={builders.isFetchingNextPage}
                onPress={() => void builders.fetchNextPage()}
              />
            </View>
          ) : null
        }
      />
      <StatusBarCover isShown={isScrolled} tone="properties" />

      <CityPicker
        isVisible={isPickingCity}
        chosen={{ name: filters.city, state: null }}
        onChoose={(next) => {
          setPickingCity(false);
          // Only this list's city: the one Home is about stays as it was.
          show({ city: next.name || undefined });
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  summary: { paddingTop: 24, paddingBottom: 14, gap: 4 },
  lead: { marginBottom: 12 },
  footer: { gap: 8, marginTop: 12 },
  footerError: { textAlign: 'center' },
});
