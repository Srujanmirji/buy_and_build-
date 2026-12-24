import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LISTING_DEALS, dealSearch, type ListingDeal } from '@/features/estate/deals';
import { DiscoverBrowse } from '@/features/estate/DiscoverBrowse';
import { openSearch } from '@/features/estate/openSearch';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { CityPicker } from '@/features/home/CityPicker';
import { NoHomes } from '@/features/home/NoHomes';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { minTouch, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const parseDeal = (value: unknown): ListingDeal => LISTING_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';

/**
 * Browse properties, pushed from Home so the Home tab stays selected. The deal
 * changes the types and budgets below it; each opens Search pre-filtered. The
 * deal lives in the URL (project rule); the city is the chosen one (`useCity`).
 */
export default function Discover() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const deal = parseDeal(params.deal);
  const { city, isReady, choose } = useCity(params.city);
  const cityName = city.name;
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
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <ScreenHeader
          leading="back"
          title="Properties"
          right={
            isReady ? (
              <Pressable
                onPress={() => setPickingCity(true)}
                accessibilityRole="button"
                accessibilityLabel={`Location, ${cityName}`}
                accessibilityHint="Choose another city"
                style={({ pressed }) => [styles.place, pressed && styles.pressed]}
              >
                <Text style={[textStyles.label, styles.placeName, { color: c.ink }]}>{cityName}</Text>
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
          {isReady ? <NoHomes deal={deal} cityName={cityName} onPickCity={() => setPickingCity(true)} /> : null}
          {isReady ? <DiscoverBrowse deal={deal} cityName={cityName} citySlug={city.slug} /> : null}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      <CityPicker
        isVisible={isPickingCity}
        chosen={city}
        onChoose={(next) => {
          setPickingCity(false);
          choose(next);
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  place: { flexShrink: 1, minHeight: minTouch, minWidth: minTouch, flexDirection: 'row', alignItems: 'center', gap: 6 },
  placeName: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
  body: { paddingTop: 20, paddingHorizontal: pageEdge },
  deals: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
