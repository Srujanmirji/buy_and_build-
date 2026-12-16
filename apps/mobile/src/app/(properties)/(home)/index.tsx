import { useState } from 'react';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openSearch } from '@/features/estate/openSearch';
import { usePlaces } from '@/features/estate/useListings';
import { CityPicker } from '@/features/home/CityPicker';
import { HomeHeader } from '@/features/home/HomeHeader';
import { NewNearby } from '@/features/home/NewNearby';
import { SectionTiles } from '@/features/home/SectionTiles';
import { dealSearch } from '@/features/estate/deals';
import { HOME_DEALS, chooseCity, parseDeal, type HomeDeal } from '@/features/home/homeDeals';
import { Chip } from '@/features/ui/Chip';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';

/** Above this text size three tiles no longer fit across (DESIGN-AUDIT.md, Dynamic Type). */
const STACK_TILES_AT_FONT_SCALE = 1.35;

/**
 * Home (screen 1). The deal and the city live in the URL, not in state
 * (project rule), so Back and a shared link restore them.
 */
export default function Home() {
  const c = useColors();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const [isScrolled, setScrolled] = useState(false);
  const { fontScale } = useWindowDimensions();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const deal = parseDeal(params.deal);
  const places = usePlaces();
  const city = chooseCity(places.data ?? [], params.city);
  const cityName = city?.name ?? '';
  const [isPickingCity, setPickingCity] = useState(false);
  const { user } = useSession();
  const unreadCount = useUnreadCount(user?.id ?? null);

  const searchFor = (words: string) => {
    // Projects have no search screen yet; typed words search homes for sale.
    const { purpose, filters } = dealSearch(deal === 'projects' ? 'buy' : deal, cityName, words);
    openSearch(purpose, filters);
  };

  return (
    <View style={styles.screen}>
    <ScrollView
      style={{ backgroundColor: c.page }}
      onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 8)}
      scrollEventThrottle={32}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      {/* White status bar text over the photo, only at the top of Home. */}
      {isFocused ? <StatusBar style={isScrolled ? 'auto' : 'light'} /> : null}
      <HomeHeader
        cityName={city?.name ?? null}
        onPickCity={() => setPickingCity(true)}
        onSearch={searchFor}
        unreadCount={unreadCount}
        // Signed out: sign in, then back to Home with the badge. Returning to a
        // pushed screen via `?next=` leaves it as the root of the Home stack with
        // no way back (DESIGN.md log, 2026-12-06), so the bell does not ask for that.
        onOpenNotifications={() => router.push(user ? '/notifications' : '/auth')}
      />

      <View style={[styles.body, { paddingLeft: EDGE + insets.left, paddingRight: EDGE + insets.right }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          accessibilityLabel="Looking to"
          contentContainerStyle={[styles.chips, { paddingRight: EDGE + insets.right }]}
          style={{ marginRight: -(EDGE + insets.right) }}
        >
          {HOME_DEALS.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              isSelected={option.id === deal}
              onPress={() => router.setParams({ deal: option.id satisfies HomeDeal })}
            />
          ))}
        </ScrollView>

        <SectionTiles isStacked={fontScale >= STACK_TILES_AT_FONT_SCALE} citySlug={city?.slug ?? null} />

        {/* Wait for the city, so the carousel asks once and for the right place. */}
        {places.isPending ? null : (
          <NewNearby deal={deal} cityName={cityName} onSeeAll={() => searchFor('')} />
        )}
      </View>

      <CityPicker
        isVisible={isPickingCity}
        places={places.data ?? []}
        chosenSlug={city?.slug ?? null}
        onChoose={(slug) => {
          setPickingCity(false);
          router.setParams({ city: slug });
        }}
        onClose={() => setPickingCity(false)}
      />
    </ScrollView>
      {/* Once scrolled, the headline would run under the clock and battery. */}
      {isScrolled ? (
        <View
          pointerEvents="none"
          style={[styles.statusBar, { height: insets.top, backgroundColor: c.page }]}
        />
      ) : null}
    </View>
  );
}

const EDGE = 16;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  page: { paddingBottom: 24 },
  body: { paddingTop: 16, gap: 22 },
  chips: { gap: 8 },
});
