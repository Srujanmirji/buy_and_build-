import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { AreaSheet } from '@/features/trades/AreaSheet';
import { ProviderRow } from '@/features/trades/ProviderRow';
import { ServicesLoading } from '@/features/trades/ServicesLoading';
import { TradeTiles } from '@/features/trades/TradeTiles';
import { providerFacts, tradeAndPlace, tradeLabel } from '@/features/trades/providerDisplay';
import { tradePhoto } from '@/features/trades/tradePhotos';
import { areaNote } from '@/features/trades/providerSearch';
import { useDirectoryArea } from '@/features/trades/useDirectoryArea';
import { useProviders } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const SEARCH = 'Search by trade or business';
/** The design draws two; "See all" opens the rest. */
const NEAR_YOU = 2;

/**
 * Services' Home, for anybody: browsing needs no account. It opens on one
 * business from the person's own district, over a photo of its trade, which is never the business's own. The
 * whole directory is in the Search tab.
 */
export default function Services() {
  const c = useColors();
  const { isScrolled, scrolling } = useScrolled();
  const [isPickingArea, setPickingArea] = useState(false);
  const area = useDirectoryArea();
  const { data, error, refetch, isRefetching } = useProviders({ trade: null, city: area.city }, area.isReady);
  // While the district is unknown, that is what to ask for again: the list follows it.
  const refresh = () => void (area.canRetry && !area.isAll ? area.retry() : refetch());
  const openSearch = (trade = '') => router.push({ pathname: '/services/search', params: { trade, q: '', all: area.all ?? '' } });

  const items = data?.items ?? [];
  // A photo that fills the screen comes first: not every trade has one.
  const first = items.find((provider) => tradePhoto(provider.category, 'home') !== null) ?? items[0];
  const others = items.filter((provider) => provider !== first).slice(0, NEAR_YOU);

  const header = (isOnPhoto: boolean) => (
    <SectionHeader
      section="services"
      place={area.place}
      onPickPlace={() => setPickingArea(true)}
      placeHint="Choose your area"
      isOnPhoto={isOnPhoto}
    />
  );
  const search = <SearchPill onPress={() => openSearch()} placeholder={SEARCH} />;

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Services' }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl {...refreshColors} refreshing={isRefetching} onRefresh={refresh} />}
      >
        {first ? (
          <PhotoHero
            photo={tradePhoto(first.category, 'home')}
            noPhotoLabel="No photo yet"
            hasTopFade
            title={tradeLabel(first.category)}
            line={[first.businessName, first.locality.trim() || first.city].filter(Boolean).join(', ')}
            detail={providerFacts(first).join(' · ')}
            top={header(true)}
          >
            <Button
              label="See the business"
              accessibilityHint={first.businessName}
              onPress={() => router.push(`/services/${first.listingCode}`)}
            />
            {search}
          </PhotoHero>
        ) : (
          <>
            {error || data ? header(false) : <ServicesLoading header={header(true)} />}
            {error ? (
              <LoadFailed error={error} title="Couldn’t load businesses" onRetry={refresh} />
            ) : data ? (
              <ScreenState
                kind="empty"
                title={area.city === null ? 'No businesses listed yet' : `No businesses listed in ${area.city} yet`}
                message="New businesses appear here as soon as they are listed."
                action={area.city === null ? undefined : { label: 'Show all areas', onPress: () => area.setAll(true) }}
              />
            ) : null}
            <View style={styles.search}>{search}</View>
          </>
        )}

        <View style={styles.trades}>
          <View style={styles.titleRow}>
            <SectionTitle title="Find by trade" />
          </View>
          <View style={styles.tiles}>
            <TradeTiles onOpen={openSearch} />
          </View>
        </View>

        {others.length > 0 ? (
          <View style={styles.near}>
            <SectionTitle
              title={area.city === null ? 'All areas' : 'Near you'}
              action={{ onPress: () => openSearch() }}
              // Why it is not their district, when the pincode could not be looked up.
              detail={area.hasFailed && !area.isAll ? areaNote({ ...area, isListed: true }) : undefined}
            />
            <View style={styles.rows}>
              {others.map((provider, index) => (
                <ProviderRow key={provider.listingCode} provider={provider} index={index} detail={tradeAndPlace(provider)} />
              ))}
            </View>
          </View>
        ) : null}
        {error && first ? (
          <View style={styles.edges}>
            <RefreshError message={error.message} onRetry={refresh} />
          </View>
        ) : null}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <AreaSheet isVisible={isPickingArea} onClose={() => setPickingArea(false)} area={area} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingBottom: 40 },
  edges: { paddingHorizontal: pageEdge },
  search: { paddingHorizontal: pageEdge, paddingTop: 12 },
  trades: { paddingHorizontal: pageEdge, paddingTop: 48 },
  titleRow: { minHeight: 48, justifyContent: 'center' },
  tiles: { marginTop: 12 },
  near: { paddingHorizontal: pageEdge, paddingTop: 52 },
  rows: { marginTop: 16, gap: 24 },
});
