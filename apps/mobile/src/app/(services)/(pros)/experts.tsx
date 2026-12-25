import { useEffect, useRef, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { ExpertCard } from '@/features/experts/ExpertCard';
import { ExpertListHeader } from '@/features/experts/ExpertListHeader';
import { expertCityParam, expertFilters, expertsTitle } from '@/features/experts/expertSearch';
import { useExpertPages } from '@/features/experts/useExperts';
import { CityPicker } from '@/features/home/CityPicker';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { WithSent } from '@/features/trades/InterestSent';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useReduceMotion } from '@/lib/motion';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const LOAD_MORE_ERROR = 'Couldn’t load more experts. Try again.';

/**
 * Expert consultants, opened from Services' Home. The search lives in the
 * route's parameters (project rule): `type` (a kind of expert), `q` and `city`
 * (a name, or "all"; the buyer's own district when unsaid).
 */
export default function Experts() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const params = useLocalSearchParams();
  const reduceMotion = useReduceMotion();
  const area = useDirectoryArea();
  const filters = expertFilters(params, area.city);
  const experts = useExpertPages(filters, params.city !== undefined || area.isReady);
  const interest = useSendInterest();
  const { isScrolled, scrolling } = useScrolled();
  const [isPickingCity, setPickingCity] = useState(false);

  const items = experts.data?.items ?? [];
  const total = experts.data?.total ?? 0;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isNarrowed = Boolean(filters.q || filters.type);

  const { isFetchNextPageError, errorUpdateCount } = experts;
  useEffect(() => {
    if (isFetchNextPageError) AccessibilityInfo.announceForAccessibility(LOAD_MORE_ERROR);
  }, [isFetchNextPageError, errorUpdateCount]);

  // A kind picked at the top changes the list far below it: take the person there.
  const list = useRef<FlatList>(null);
  const resultsAt = useRef(0);
  const show = (change: { q?: string; type?: string; city?: string }) => {
    router.setParams(change);
    // Short of the status bar's cover, so the heading is not under it.
    if (change.type) {
      list.current?.scrollToOffset({
        offset: Math.max(0, resultsAt.current - insets.top),
        animated: !reduceMotion,
      });
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      {/* The iPhone's edge swipe would leave the page instead of closing "Interest sent". */}
      <Stack.Screen
        options={{ headerShown: false, title: 'Experts', gestureEnabled: !interest.sent }}
      />
      <WithSent interest={interest}>
        <FlatList
          ref={list}
          {...scrolling}
          data={items}
          keyExtractor={(expert) => expert.listingCode}
          renderItem={({ item }) => (
            <View style={[styles.item, sides]}>
              <ExpertCard expert={item} interest={interest} />
            </View>
          )}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={
            <RefreshControl
              {...refreshColors}
              refreshing={experts.isRefetching && !experts.isFetchingNextPage}
              onRefresh={() => void experts.refetch()}
            />
          }
          ListHeaderComponent={
            <View>
              <ExpertListHeader filters={filters} onChange={show} />
              <View
                style={[styles.summary, sides]}
                onLayout={(event) => {
                  resultsAt.current = event.nativeEvent.layout.y;
                }}
              >
                {total > 0 ? (
                  <Text
                    style={[textStyles.titleSmall, { color: c.ink }]}
                    accessibilityRole="header"
                    accessibilityLiveRegion="polite"
                  >
                    {expertsTitle(total, filters.city)}
                  </Text>
                ) : null}
                <View style={styles.links}>
                  <TextLink label="Choose a city" onPress={() => setPickingCity(true)} />
                  {filters.city ? (
                    <TextLink
                      label="Show all cities"
                      onPress={() => show({ city: expertCityParam('') })}
                    />
                  ) : null}
                  {filters.type ? (
                    <TextLink label="Show every kind" onPress={() => show({ type: undefined })} />
                  ) : null}
                </View>
                {experts.isRefetchError && total > 0 ? (
                  <RefreshError
                    message={experts.error.message}
                    onRetry={() => void experts.refetch()}
                  />
                ) : null}
              </View>
            </View>
          }
          ListEmptyComponent={
            experts.data === undefined && experts.error ? (
              <LoadFailed
                error={experts.error}
                title="Couldn’t load experts"
                tone="services"
                onRetry={() => void experts.refetch()}
              />
            ) : experts.data === undefined || experts.hasNextPage ? (
              // Or a first page made up of people they blocked, with more to come.
              <View style={sides}>
                <LoadingSkeleton label="Loading experts" variant="row" count={3} />
              </View>
            ) : isNarrowed ? (
              <ScreenState
                kind="empty"
                tone="services"
                icon="search"
                title="No experts match"
                message="Try another kind of expert or other words."
                action={{
                  label: 'Clear filters',
                  onPress: () => show({ q: undefined, type: undefined }),
                }}
              />
            ) : (
              <ScreenState
                kind="empty"
                tone="services"
                icon="briefcase"
                title={
                  filters.city
                    ? `No experts listed in ${filters.city} yet`
                    : 'No experts listed yet'
                }
                message="New experts appear here as soon as they are listed."
                action={
                  filters.city
                    ? {
                        label: 'Show all cities',
                        onPress: () => show({ city: expertCityParam('') }),
                      }
                    : undefined
                }
              />
            )
          }
          ListFooterComponent={
            experts.hasNextPage && (items.length > 0 || isFetchNextPageError) ? (
              <View style={[styles.footer, sides]}>
                {isFetchNextPageError ? (
                  <Text style={[textStyles.caption, styles.footerError, { color: c.danger }]}>
                    {LOAD_MORE_ERROR}
                  </Text>
                ) : null}
                <Button
                  label="Load more"
                  variant="secondary"
                  isLoading={experts.isFetchingNextPage}
                  onPress={() => void experts.fetchNextPage()}
                />
              </View>
            ) : null
          }
        />
        <StatusBarCover isShown={isScrolled} tone="services" />
      </WithSent>

      <CityPicker
        isVisible={isPickingCity}
        chosen={{ name: filters.city, state: null }}
        onChoose={(next) => {
          setPickingCity(false);
          // Only this list's city: the one Home is about stays as it was.
          show({ city: expertCityParam(next.name) });
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  summary: { paddingTop: 32, paddingBottom: 14, gap: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  item: { paddingBottom: 12 },
  footer: { gap: 8 },
  footerError: { textAlign: 'center' },
});
