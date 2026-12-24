import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LISTING_DEALS, dealSearch, type ListingDeal } from '@/features/estate/deals';
import { DiscoverBrowse } from '@/features/estate/DiscoverBrowse';
import { openSearch } from '@/features/estate/openSearch';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { usePlaces } from '@/features/estate/useListings';
import { CityPicker } from '@/features/home/CityPicker';
import { chooseCity, citiesToOffer } from '@/features/home/homeDeals';
import { StatusBarCover } from '@/features/home/StatusBarCover';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { minTouch, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const parseDeal = (value: unknown): ListingDeal => LISTING_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';

/**
 * Browse properties, pushed from Home so the Home tab stays selected. The deal
 * changes the types and budgets below it; each opens Search pre-filtered. Deal
 * and city live in the URL (project rule).
 */
export default function Discover() {
  const c = useColors();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const deal = parseDeal(params.deal);
  const places = usePlaces();
  const cities = citiesToOffer(places.data);
  const city = chooseCity(cities, params.city);
  const cityName = city?.name ?? '';
  const [isPickingCity, setPickingCity] = useState(false);
  const [isScrolled, setScrolled] = useState(false);
  const [words, setWords] = useState('');

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 8)}
        scrollEventThrottle={32}
        style={{ backgroundColor: c.page }}
        contentContainerStyle={styles.page}
      >
        <ScreenHeader
          leading="back"
          title="Properties"
          right={
            city ? (
              <Pressable
                onPress={() => setPickingCity(true)}
                accessibilityRole="button"
                accessibilityLabel={`Location, ${city.name}`}
                accessibilityHint="Choose another city"
                style={({ pressed }) => [styles.place, pressed && styles.pressed]}
              >
                <Text style={[textStyles.label, styles.placeName, { color: c.ink }]}>{city.name}</Text>
                <Icon name="chevronDown" size={18} color={c.ink} />
              </Pressable>
            ) : undefined
          }
        />

        <View style={styles.body}>
          <SearchPill
            value={words}
            onChangeText={setWords}
            placeholder="Locality, project or landmark"
            maxLength={MAX_SEARCH_TEXT}
            onSubmit={(typed) => {
              const { purpose, filters } = dealSearch(deal, cityName, typed);
              openSearch(purpose, filters);
            }}
          />
          <View style={styles.deals} accessibilityLabel="Deal type">
            {LISTING_DEALS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                isSelected={option.id === deal}
                onPress={() => router.setParams({ deal: option.id })}
              />
            ))}
          </View>

          {/* Wait for the city, so the shortcuts and localities are for the right place. */}
          {places.isPending ? null : <DiscoverBrowse deal={deal} cityName={cityName} citySlug={city?.slug ?? null} />}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      <CityPicker
        isVisible={isPickingCity}
        places={cities}
        chosenSlug={city?.slug ?? null}
        onChoose={(slug) => {
          setPickingCity(false);
          router.setParams({ city: slug });
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 60 },
  place: { flexShrink: 1, minHeight: minTouch, minWidth: minTouch, flexDirection: 'row', alignItems: 'center', gap: 6 },
  placeName: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
  body: { paddingTop: 20, paddingHorizontal: pageEdge },
  deals: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
