import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LISTING_DEALS, dealSearch, type ListingDeal } from '@/features/estate/deals';
import { DiscoverBrowse } from '@/features/estate/DiscoverBrowse';
import { openSearch } from '@/features/estate/openSearch';
import { usePlaces } from '@/features/estate/useListings';
import { CityPicker } from '@/features/home/CityPicker';
import { chooseCity } from '@/features/home/homeDeals';
import { Icon } from '@/features/ui/Icon';
import { Segmented } from '@/features/ui/Segmented';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

const parseDeal = (value: unknown): ListingDeal => LISTING_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';

/**
 * Property discovery (screen 2), pushed from Home so the Home tab stays
 * selected. The deal switch changes the budgets and types below it; each
 * opens Search pre-filtered. Deal and city live in the URL (project rule).
 *
 * No map button: a results map needs clustering the app doesn't have yet
 * (logged in DESIGN.md, 2026-11-20).
 */
export default function Discover() {
  const c = useColors();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const deal = parseDeal(params.deal);
  const places = usePlaces();
  const city = chooseCity(places.data ?? [], params.city);
  const cityName = city?.name ?? '';
  const [isPickingCity, setPickingCity] = useState(false);
  const [words, setWords] = useState('');

  const searchWords = () => {
    const { purpose, filters } = dealSearch(deal, cityName, words.trim());
    openSearch(purpose, filters);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
    >
      <Stack.Screen options={{ title: 'Properties', headerLargeTitleEnabled: true }} />

      {city ? (
        <Pressable
          onPress={() => setPickingCity(true)}
          accessibilityRole="button"
          accessibilityLabel={`Location, ${city.name}`}
          accessibilityHint="Choose another city"
          style={styles.place}
        >
          <Text style={[textStyles.subheadline, { color: c.muted }]}>{city.name}</Text>
          <Icon name="chevronDown" size={13} color={c.muted} />
        </Pressable>
      ) : null}

      <Segmented
        options={LISTING_DEALS}
        selected={deal}
        onSelect={(next) => router.setParams({ deal: next })}
        accessibilityLabel="Deal type"
      />

      <View style={[styles.search, { backgroundColor: c.surfaceDim }]}>
        <Icon name="search" size={18} color={c.muted} />
        <TextInput
          value={words}
          onChangeText={setWords}
          onSubmitEditing={searchWords}
          placeholder="Locality, project or landmark"
          placeholderTextColor={c.placeholder}
          accessibilityLabel={`Search ${LISTING_DEALS.find((option) => option.id === deal)?.noun ?? 'properties'}`}
          returnKeyType="search"
          enterKeyHint="search"
          autoCorrect={false}
          style={[textStyles.body, styles.input, { color: c.ink }]}
        />
      </View>

      {/* Wait for the city, so the shortcuts and localities are for the right place. */}
      {places.isPending ? null : <DiscoverBrowse deal={deal} cityName={cityName} citySlug={city?.slug ?? null} />}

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
  page: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: minTouch, alignSelf: 'flex-start' },
  search: {
    minHeight: minTouch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  input: { flex: 1, paddingVertical: 10 },
});
