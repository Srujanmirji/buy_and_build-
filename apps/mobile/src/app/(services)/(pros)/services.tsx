import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { HomeTiles } from '@/features/trades/HomeTiles';
import { IconRow, RowsCard } from '@/features/trades/IconRow';
import { WithSent } from '@/features/trades/InterestSent';
import { PeopleRow } from '@/features/trades/PeopleRow';
import { ProviderRow } from '@/features/trades/ProviderRow';
import { ServicesLoading } from '@/features/trades/ServicesLoading';
import { ServicesProblem } from '@/features/trades/ServicesProblem';
import { ListWorkCard } from '@/features/trades/TintCard';
import { ToolStrip } from '@/features/trades/ToolStrip';
import { TradeTiles } from '@/features/trades/TradeTiles';
import { directoryHeading, tradeAndPlace } from '@/features/trades/providerDisplay';
import { areaNote } from '@/features/trades/providerSearch';
import { HOME_TRADES } from '@/features/trades/tradeLayout';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { useSendInterest } from '@/features/trades/useSendInterest';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Round pictures to swipe along, then two as cards; "See all" opens the rest. */
const PEOPLE = 8;
const NEAR_YOU = 2;

/**
 * Services' Home, for anybody: browsing needs no account. People in the person's
 * own district first, then trades to pick from. The whole directory is in the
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
  const { data, error, refetch, hasNextPage } = useProviders(
    { trade: null, city: area.city },
    area.isReady,
  );
  // While the district is unknown, that is what to ask for again: the list follows it.
  const refresh = () => (area.canRetry && !area.isAll ? area.retry() : refetch());
  // `typing` opens the keyboard there: only the search bar asks for it, not "See all".
  const openSearch = (typing: '' | '1') =>
    router.push({
      pathname: '/services/search',
      params: { trade: '', q: '', all: area.all ?? '', typing },
    });
  const openTrade = (trade: string) =>
    router.push({ pathname: '/trades/[trade]', params: { trade, all: area.all ?? '' } });

  const openTrades = () => router.push({ pathname: '/trades', params: { all: area.all ?? '' } });

  const people = (data?.items ?? []).slice(0, PEOPLE);
  const items = people.slice(0, NEAR_YOU);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isFailed = !data && error !== null;

  const near = data ? (
    items.length > 0 ? (
      <>
        <View style={[styles.who, sides]}>
          <Text
            style={[textStyles.display, { color: c.ink }]}
            accessibilityRole="header"
            maxFontSizeMultiplier={displayMaxScale}
          >
            Who do you need?
          </Text>
          <Text style={[textStyles.body, { color: c.muted }]}>
            {directoryHeading({ total: data.total, trade: null, city: area.city, q: '' })}
          </Text>
        </View>
        <PeopleRow providers={people} />
        <View style={[styles.section, sides]}>
          <SectionTitle
            title={area.city === null ? 'All areas' : 'Near you'}
            action={{ onPress: () => openSearch(''), accessibilityLabel: 'See all businesses' }}
            // Why it is not their district, when the pincode could not be looked up.
            detail={
              area.hasFailed && !area.isAll ? areaNote({ ...area, isListed: true }) : undefined
            }
          />
          <View style={styles.cards}>
            {items.map((provider, index) => (
              <ProviderRow
                key={provider.listingCode}
                provider={provider}
                index={index}
                detail={tradeAndPlace(provider)}
                interest={interest}
              />
            ))}
          </View>
        </View>
      </>
    ) : (
      <ScreenState
        kind="empty"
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
    )
  ) : null;

  const content = () => {
    if (isFailed && error) return <ServicesProblem error={error} onRetry={refresh} />;
    // Nothing to show and more to come: the first page was all from people they blocked.
    if (!data || (items.length === 0 && hasNextPage && !error)) return <ServicesLoading />;
    return (
      <>
        {near}
        {error ? (
          <View style={sides}>
            <RefreshError message={error.message} onRetry={refresh} />
          </View>
        ) : null}
        <View style={[styles.section, sides]}>
          <SectionTitle
            title="Find by trade"
            action={{ onPress: openTrades, accessibilityLabel: 'See all trades' }}
          />
          <TradeTiles trades={HOME_TRADES} onOpen={openTrade} />
        </View>
        <View style={[styles.section, styles.cards, sides]}>
          <RowsCard>
            <IconRow
              icon="briefcase"
              title="Expert consultants"
              subtitle="Advice before you buy or build"
              onPress={() => router.push('/experts')}
            />
          </RowsCard>
          <ListWorkCard />
        </View>
        <View style={[styles.section, sides]}>
          <SectionTitle title="Need materials or a home?" />
          <HomeTiles />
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
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={
            <PullToRefresh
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
          <View style={[styles.search, sides]}>
            <SearchPill onPress={() => openSearch('1')} placeholder="Mason, plumber, architect" />
          </View>
          <ToolStrip />
          {content()}
        </ScrollView>
        <StatusBarCover isShown={isScrolled} />
        <AreaSheet isVisible={isPickingArea} onClose={() => setPickingArea(false)} area={area} />
      </WithSent>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  search: { paddingTop: 14 },
  who: { paddingTop: 4, paddingBottom: 12, gap: 2 },
  section: { paddingTop: 16, gap: 6 },
  cards: { gap: 12 },
});
