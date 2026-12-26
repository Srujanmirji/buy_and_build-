import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { AlsoNeeded } from '@/features/trades/AlsoNeeded';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { DirectoryFooter } from '@/features/trades/DirectoryFooter';
import { WithSent } from '@/features/trades/InterestSent';
import { NoMatch } from '@/features/trades/NoMatch';
import { NeighbourhoodFilter, NoneInAreas } from '@/features/trades/NeighbourhoodFilter';
import { ProviderFeature } from '@/features/trades/ProviderFeature';
import { ProviderRow } from '@/features/trades/ProviderRow';
import {
  directoryHeading,
  noneListed,
  providerPlace,
  tradeAndPlace,
  tradePlural,
} from '@/features/trades/providerDisplay';
import { areaNote } from '@/features/trades/providerSearch';
import { tradeChips } from '@/features/trades/tradeLayout';
import { findTrade } from '@/features/trades/tradeList';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { Chip } from '@/features/ui/Chip';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/** One trade's businesses in the person's district: `/trades/electricians`, or `/trades/all`. */
export default function TradePros() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const { isScrolled, scrolling } = useScrolled();
  const { trade: param = 'all' } = useLocalSearchParams<{ trade: string }>();
  const trade = param === 'all' ? null : param;
  const area = useDirectoryArea();
  const interest = useSendInterest();
  const list = useProviders({ trade, city: area.city, areas: area.areas }, area.isReady);
  const { data, error, refetch, isRefetching, isFetchingNextPage } = list;
  const refresh = () => void (area.canRetry && !area.isAll ? area.retry() : refetch());
  const pick = (next: string) => router.setParams({ trade: next });
  const keyboard = useKeyboardInset();
  const [isPickingArea, setPickingArea] = useState(false);

  const title = trade === null ? 'All businesses' : tradePlural(trade);
  const placeOf = trade === null ? tradeAndPlace : providerPlace;
  const district = area.city === null ? '' : ` in ${area.city} district`;
  const page = {
    contentInsetAdjustmentBehavior: 'automatic' as const,
    keyboardShouldPersistTaps: 'handled' as const,
    // With nobody listed there is a pincode box: scrolling to it must not put the keyboard away.
    keyboardDismissMode: 'interactive' as const,
    automaticallyAdjustKeyboardInsets: true,
    style: { backgroundColor: c.surface, marginBottom: keyboard },
    contentContainerStyle: [styles.page, { paddingBottom: PAGE_END + tabSpace }],
    refreshControl: (
      <RefreshControl
        {...refreshColors}
        refreshing={isRefetching && !isFetchingNextPage}
        onRefresh={refresh}
      />
    ),
  };
  // The iPhone's edge swipe would leave the page instead of closing "Interest sent".
  const screen = (
    <Stack.Screen options={{ headerShown: false, title, gestureEnabled: !interest.sent }} />
  );

  const chosen = trade === null ? 'all' : (findTrade(trade)?.code ?? trade);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const bar = {
    leading: 'back' as const,
    onLeading: () => (router.canGoBack() ? router.back() : router.replace('/services')),
    title,
    subtitle: area.city === null ? 'Businesses in all areas' : `Businesses${district}`,
    right: (
      <HeaderButton
        icon="search"
        label="Search services"
        onPress={() =>
          router.push({
            pathname: '/services/search',
            params: { trade: trade ?? '', q: '', all: area.all ?? '' },
          })
        }
      />
    ),
  };

  // With neighbourhoods chosen, the list stays, with its way back to the whole district.
  if (data && data.total === 0 && area.areas.length === 0) {
    return (
      <>
        {screen}
        <ScrollView {...page} {...scrolling}>
          <ScreenHeader {...bar} />
          <NoMatch
            trade={param}
            title={noneListed({ trade, district })}
            area={area}
            onPick={pick}
          />
        </ScrollView>
        <StatusBarCover isShown={isScrolled} />
      </>
    );
  }

  const header = (
    <View>
      <ScreenHeader {...bar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chips}
          contentContainerStyle={[styles.chipRow, sides]}
          accessibilityLabel="Trade"
        >
          <NeighbourhoodFilter area={area} trade={trade} />
          {tradeChips(chosen).map((id) => (
            <Chip
              key={id}
              label={id === 'all' ? 'All' : tradePlural(id)}
              isSelected={id === chosen}
              onPress={() => pick(id)}
            />
          ))}
        </ScrollView>
      </ScreenHeader>
      <View style={[styles.count, sides]} accessibilityLiveRegion="polite">
        {data && data.total > 0 ? (
          <SectionTitle
            title={directoryHeading({ total: data.total, trade, city: null, q: '' })}
            action={{ label: 'Change area', onPress: () => setPickingArea(true) }}
          />
        ) : null}
        {area.areas.length > 0 ? (
          <Text style={[textStyles.note, { color: c.muted }]}>{area.areas.join(', ')}</Text>
        ) : null}
        {area.hasFailed && !area.isAll ? (
          <Text style={[textStyles.note, { color: c.muted }]}>
            {areaNote({ ...area, isListed: true })}
          </Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <>
      {screen}
      <WithSent interest={interest}>
        <FlatList
          {...page}
          {...scrolling}
          data={data?.items ?? []}
          keyExtractor={(provider) => provider.listingCode}
          ListHeaderComponent={header}
          ListEmptyComponent={
            error ? (
              <LoadFailed
                error={error}
                title="Couldn’t load businesses"
                onRetry={refresh}
              />
            ) : data?.total === 0 ? (
              <NoneInAreas area={area} trade={trade} />
            ) : (
              <View style={[styles.loading, sides]}>
                <LoadingSkeleton label="Loading businesses" variant="full" count={1} />
                <LoadingSkeleton label="Loading businesses" variant="row" count={2} />
              </View>
            )
          }
          renderItem={({ item, index }) => (
            <View style={[styles.item, sides]}>
              {index === 0 ? (
                <ProviderFeature provider={item} place={placeOf(item)} interest={interest} />
              ) : (
                <ProviderRow
                  provider={item}
                  index={index}
                  detail={placeOf(item)}
                  interest={interest}
                />
              )}
            </View>
          )}
          ListFooterComponent={
            <>
              <DirectoryFooter list={list} onRetry={refresh} />
              {data && data.total > 0 ? (
                <View style={sides}>
                  <AlsoNeeded trade={param} onPick={pick} />
                </View>
              ) : null}
            </>
          }
        />
        <StatusBarCover isShown={isScrolled} />
        <AreaSheet isVisible={isPickingArea} onClose={() => setPickingArea(false)} area={area} />
      </WithSent>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  // Out to the screen's edges, so the row scrolls off them.
  chips: { marginHorizontal: -pageEdge, flexGrow: 0 },
  chipRow: { gap: 8 },
  count: { paddingTop: 8 },
  loading: { paddingTop: 12, gap: 12 },
  item: { paddingBottom: 12 },
});
