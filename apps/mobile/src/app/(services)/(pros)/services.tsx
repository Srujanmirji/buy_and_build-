import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { HomeTiles } from '@/features/trades/HomeTiles';
import { WithSent } from '@/features/trades/InterestSent';
import { NearCard } from '@/features/trades/ProviderRow';
import { ServicesHero } from '@/features/trades/ServicesHero';
import { ServicesLoading } from '@/features/trades/ServicesLoading';
import { ServicesProblem } from '@/features/trades/ServicesProblem';
import { TradeTiles } from '@/features/trades/TradeTiles';
import { tradeAndPlace } from '@/features/trades/providerDisplay';
import { areaNote } from '@/features/trades/providerSearch';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The design draws two; "See all" opens the rest. */
const NEAR_YOU = 2;

/**
 * Services' Home, for anybody: browsing needs no account. Trades to pick from,
 * then businesses in the person's own district. The whole directory is in the
 * Search tab.
 */
export default function Services() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const { isScrolled, scrolling } = useScrolled();
  const [isPickingArea, setPickingArea] = useState(false);
  const area = useDirectoryArea();
  const interest = useSendInterest();
  const { data, error, refetch, isRefetching, hasNextPage } = useProviders(
    { trade: null, city: area.city },
    area.isReady,
  );
  // While the district is unknown, that is what to ask for again: the list follows it.
  const refresh = () => void (area.canRetry && !area.isAll ? area.retry() : refetch());
  const openSearch = () =>
    router.push({
      pathname: '/services/search',
      params: { trade: '', q: '', all: area.all ?? '' },
    });
  const openTrade = (trade: string) =>
    router.push({ pathname: '/trades/[trade]', params: { trade, all: area.all ?? '' } });

  const openTrades = () => router.push({ pathname: '/trades', params: { all: area.all ?? '' } });

  const items = (data?.items ?? []).slice(0, NEAR_YOU);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isFailed = !data && error !== null;

  const content = () => {
    if (isFailed && error)
      return <ServicesProblem error={error} onRetry={refresh} bottom={PAGE_END + tabSpace} />;
    // Nothing to show and more to come: the first page was all from people they blocked.
    if (!data || (items.length === 0 && hasNextPage && !error)) return <ServicesLoading />;
    return (
      <>
        <ServicesHero onSearch={openSearch} onTrade={openTrade} />
        <View style={[styles.section, sides]}>
          <SectionTitle
            title="Find by trade"
            action={{ onPress: openTrades, accessibilityLabel: 'See all trades' }}
          />
          <View style={styles.under}>
            <TradeTiles onOpen={openTrade} />
          </View>
          <View style={styles.under}>
            <DisclosureRow
              title="Expert consultants"
              subtitle="Advice before you buy or build"
              onPress={() => router.push('/experts')}
            />
          </View>
        </View>
        {items.length > 0 ? (
          <View style={[styles.section, sides]}>
            <SectionTitle
              title={area.city === null ? 'All areas' : 'Near you'}
              action={{ onPress: openSearch, accessibilityLabel: 'See all businesses' }}
              // Why it is not their district, when the pincode could not be looked up.
              detail={
                area.hasFailed && !area.isAll ? areaNote({ ...area, isListed: true }) : undefined
              }
            />
            <View style={styles.cards}>
              {items.map((provider, index) => (
                <NearCard
                  key={provider.listingCode}
                  provider={provider}
                  index={index}
                  detail={tradeAndPlace(provider)}
                  interest={interest}
                />
              ))}
            </View>
          </View>
        ) : (
          <ScreenState
            kind="empty"
            tone="services"
            title={
              area.city === null
                ? 'No businesses listed yet'
                : `No businesses listed in ${area.city} yet`
            }
            message="New businesses appear here as soon as they are listed."
            action={
              area.city === null
                ? undefined
                : { label: 'Show all areas', onPress: () => area.setAll(true) }
            }
          />
        )}
        {error ? (
          <View style={sides}>
            <RefreshError message={error.message} onRetry={refresh} />
          </View>
        ) : null}
        <View style={[styles.section, sides]}>
          <SectionTitle title="Need materials or a home?" />
          <View style={styles.tiles}>
            <HomeTiles />
          </View>
        </View>
      </>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Services' }} />
      <WithSent interest={interest}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          {...scrolling}
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: c.surface }}
          contentContainerStyle={[
            styles.page,
            { paddingBottom: isFailed ? 0 : PAGE_END + tabSpace },
          ]}
          refreshControl={
            <RefreshControl
              {...refreshColors}
              refreshing={isRefetching}
              onRefresh={refresh}
              // Android draws under the status bar; iPhone insets the scroll view itself.
              progressViewOffset={process.env.EXPO_OS === 'android' ? insets.top : 0}
            />
          }
        >
          <SectionHeader
            section="services"
            place={area.place}
            onPickPlace={() => setPickingArea(true)}
            placeHint="Choose your area"
          />
          {content()}
        </ScrollView>
        <StatusBarCover isShown={isScrolled} tone="neutral" />
        <AreaSheet isVisible={isPickingArea} onClose={() => setPickingArea(false)} area={area} />
      </WithSent>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  section: { paddingTop: 36 },
  under: { marginTop: 8 },
  cards: { marginTop: 12, gap: 12 },
  tiles: { marginTop: 16 },
});
