import { useState } from 'react';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { searchParam, webSearchUrl } from '@/features/estate/savedSearch';
import { usePlaces } from '@/features/estate/useListings';
import { CityPicker } from '@/features/home/CityPicker';
import { HomeHeader } from '@/features/home/HomeHeader';
import { NewNearby } from '@/features/home/NewNearby';
import { SectionTiles } from '@/features/home/SectionTiles';
import { HOME_DEALS, chooseCity, dealSearch, parseDeal, type HomeDeal } from '@/features/home/homeDeals';
import { Chip } from '@/features/ui/Chip';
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
  const { fontScale } = useWindowDimensions();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const deal = parseDeal(params.deal);
  const places = usePlaces();
  const city = chooseCity(places.data ?? [], params.city);
  const cityName = city?.name ?? '';
  const [isPickingCity, setPickingCity] = useState(false);

  const openSearch = (words: string) => {
    // Projects have no search screen yet; typed words search homes for sale.
    const { purpose, filters } = dealSearch(deal === 'projects' ? 'buy' : deal, cityName, words);
    router.push({ pathname: '/properties', params: { search: searchParam(webSearchUrl(purpose, filters)) } });
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      {/* White status bar text over the photo, only while Home is on screen. */}
      {isFocused ? <StatusBar style="light" /> : null}
      <HomeHeader cityName={city?.name ?? null} onPickCity={() => setPickingCity(true)} onSearch={openSearch} />

      <View style={styles.body}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          accessibilityLabel="Looking to"
          contentContainerStyle={styles.chips}
          style={styles.bleed}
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

        <SectionTiles isStacked={fontScale >= STACK_TILES_AT_FONT_SCALE} />

        {/* Wait for the city, so the carousel asks once and for the right place. */}
        {places.isPending ? null : (
          <NewNearby deal={deal} cityName={cityName} onSeeAll={() => openSearch('')} />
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
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 24 },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 22 },
  chips: { gap: 8, paddingRight: 16 },
  bleed: { marginRight: -16 },
});
