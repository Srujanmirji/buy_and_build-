import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LISTING_DEALS, searchForWords, type ListingDeal } from '@/features/estate/deals';
import { DiscoverBrowse } from '@/features/estate/DiscoverBrowse';
import { openSearch } from '@/features/estate/openSearch';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { CityPicker } from '@/features/home/CityPicker';
import { HOME_DEALS } from '@/features/home/homeDeals';
import { NoHomes } from '@/features/home/NoHomes';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { projectListParams } from '@/features/projects/projectSearch';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { displayMaxScale, minTouch, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const parseDeal = (value: unknown): ListingDeal =>
  LISTING_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';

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
  const [words, setWords] = useState('');
  const { isScrolled, scrolling } = useScrolled();

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <ScreenHeader
          leading="back"
          title="Properties"
          right={
            isReady ? (
              <CityButton name={cityName} onPress={() => setPickingCity(true)} />
            ) : undefined
          }
        >
          <SearchPill
            value={words}
            onChangeText={setWords}
            placeholder="Area, project or landmark"
            maxLength={MAX_SEARCH_TEXT}
            onSubmit={(typed) => {
              const { purpose, filters } = searchForWords(deal, cityName, typed);
              openSearch(purpose, filters);
            }}
          />
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            accessibilityLabel="Deal type"
            style={styles.bleed}
            contentContainerStyle={styles.deals}
          >
            {HOME_DEALS.map(({ id, label }) => (
              <Chip
                key={id}
                label={label}
                isSelected={deal === id}
                isOnHeader
                onPress={() =>
                  id === 'projects'
                    ? router.push({ pathname: '/projects', params: projectListParams(cityName) })
                    : router.setParams({ deal: id })
                }
              />
            ))}
          </ScrollView>
        </ScreenHeader>

        {/* Wait for the city, so the shortcuts and localities are for the right place. */}
        {isReady ? (
          <>
            <View style={styles.sides}>
              <Text
                style={[textStyles.display, { color: c.ink }]}
                accessibilityRole="header"
                maxFontSizeMultiplier={displayMaxScale}
              >
                What are you after in {cityName}?
              </Text>
              <NoHomes deal={deal} cityName={cityName} onPickCity={() => setPickingCity(true)} />
            </View>
            <DiscoverBrowse deal={deal} cityName={cityName} citySlug={city.slug} />
          </>
        ) : null}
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

function CityButton({ name, onPress }: { name: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Location, ${name}`}
      accessibilityHint="Choose another city"
      style={({ pressed }) => [styles.place, pressed && styles.pressed]}
    >
      <Icon name="pin" size={20} color={c.onHeader} />
      <Text style={[textStyles.rowTitle, styles.placeName, { color: c.onHeader }]}>{name}</Text>
      <Icon name="chevronDown" size={16} color={c.onHeader} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  place: {
    flexShrink: 1,
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeName: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
  bleed: { marginHorizontal: -pageEdge },
  deals: { gap: 8, paddingHorizontal: pageEdge },
  sides: { paddingTop: 20, paddingHorizontal: pageEdge },
});
