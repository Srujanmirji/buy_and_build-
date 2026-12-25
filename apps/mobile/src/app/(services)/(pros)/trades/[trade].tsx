import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { DirectoryFooter } from '@/features/trades/DirectoryFooter';
import { WithSent } from '@/features/trades/InterestSent';
import { NoMatchBody, NoMatchHeader } from '@/features/trades/NoMatch';
import { PincodeForm } from '@/features/trades/PincodeForm';
import { ProviderFeature } from '@/features/trades/ProviderFeature';
import { ProviderRow } from '@/features/trades/ProviderRow';
import {
  providerPlace,
  tradeAndPlace,
  noneListed,
  tradePlural,
} from '@/features/trades/providerDisplay';
import { tradeChips } from '@/features/trades/tradeLayout';
import { tradeCut } from '@/features/trades/tradePhotos';
import { findTrade } from '@/features/trades/tradeList';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { useTitleFits } from '@/features/trades/useTitleFits';
import { NeighbourhoodFilter, NoneInAreas } from '@/features/trades/NeighbourhoodFilter';
import { Chip } from '@/features/ui/Chip';
import { CutOut } from '@/features/ui/CutOut';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { displayMaxScale, pageEdge, refreshColors, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/** How far the pincode card reaches up over the header. */
const LIFT = 60;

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
  const { width } = useWindowDimensions();

  const title = trade === null ? 'All businesses' : tradePlural(trade);
  // `ScreenHeader` gives words beside a picture 54% of the width between the margins.
  const column = (width - 2 * pageEdge - insets.left - insets.right) * 0.54;
  const { fits, probe } = useTitleFits(title, column, textStyles.pageTitle, displayMaxScale);
  const district = area.city === null ? '' : ` in ${area.city} district`;
  const page = {
    contentInsetAdjustmentBehavior: 'automatic' as const,
    keyboardShouldPersistTaps: 'handled' as const,
    // The pincode box is the only field here: scrolling to it must not put the keyboard away.
    keyboardDismissMode: 'interactive' as const,
    automaticallyAdjustKeyboardInsets: true,
    style: { backgroundColor: c.page, marginBottom: keyboard },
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

  // With neighbourhoods chosen, the list stays, with its way back to the whole district.
  if (data && data.total === 0 && area.areas.length === 0) {
    return (
      <>
        {screen}
        <ScrollView {...page} {...scrolling}>
          <NoMatchHeader trade={param} title={noneListed({ trade, district })} />
          <NoMatchBody trade={param} area={area} onPick={pick} />
        </ScrollView>
        <StatusBarCover isShown={isScrolled} tone="services" />
      </>
    );
  }

  const cut = trade === null || !fits ? null : tradeCut(trade);
  const chosen = trade === null ? 'all' : (findTrade(trade)?.code ?? trade);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const header = (
    <View>
      {probe}
      <ScreenHeader
        leading="back"
        onLeading={() => (router.canGoBack() ? router.back() : router.replace('/services'))}
        title={title}
        subtitle={area.city === null ? 'Businesses in all areas' : `Businesses${district}`}
        tone="services"
        overlap={LIFT + 24}
        art={
          cut ? (
            <View style={styles.art}>
              <CutOut name={cut} height={300 * scale} />
            </View>
          ) : undefined
        }
      />
      <View style={sides}>
        <OverlapCard lift={LIFT}>
          <PincodeForm area={area} />
        </OverlapCard>
        <View style={styles.chips} accessibilityLabel="Trade">
          {tradeChips(chosen).map((id) => (
            <Chip
              key={id}
              label={id === 'all' ? 'All' : tradePlural(id)}
              isSelected={id === chosen}
              onPress={() => pick(id)}
            />
          ))}
        </View>
        {data && data.total > 0 ? (
          <Text
            style={[textStyles.heading, styles.count, { color: c.ink }]}
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {data.total} {data.total === 1 ? 'business' : 'businesses'}
          </Text>
        ) : null}
      </View>
      <NeighbourhoodFilter area={area} trade={trade} />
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
                tone="services"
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
                <ProviderFeature provider={item} interest={interest} />
              ) : (
                <ProviderRow
                  provider={item}
                  index={index}
                  detail={trade === null ? tradeAndPlace(item) : providerPlace(item)}
                  interest={interest}
                />
              )}
            </View>
          )}
          ListFooterComponent={<DirectoryFooter list={list} onRetry={refresh} />}
        />
        <StatusBarCover isShown={isScrolled} tone="services" />
      </WithSent>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  // Lifted to sit level with Back, as drawn; the header's foot cuts it off.
  art: { marginTop: -62, marginRight: 16 },
  chips: { marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  count: { marginTop: 24 },
  loading: { paddingTop: 16, gap: 12 },
  item: { paddingTop: 12 },
});
