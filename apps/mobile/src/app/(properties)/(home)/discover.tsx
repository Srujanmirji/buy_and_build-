import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LISTING_DEALS, dealSearch, type ListingDeal } from '@/features/estate/deals';
import { DiscoverBrowse } from '@/features/estate/DiscoverBrowse';
import { openSearch } from '@/features/estate/openSearch';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { CityPicker } from '@/features/home/CityPicker';
import { NoHomes } from '@/features/home/NoHomes';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { Segmented } from '@/features/ui/Segmented';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const parseDeal = (value: unknown): ListingDeal => LISTING_DEALS.find((deal) => deal.id === value)?.id ?? 'buy';

/** The villa is drawn 390 of the board's 412 wide, 818 by 419 in its file. It stops growing on a wide screen. */
const ART_SHARE = 390 / 412;
const ART_SHAPE = 419 / 818;
const ART_MAX_SCREEN = 480;

/**
 * Browse properties, pushed from Home so the Home tab stays selected. The deal
 * changes the types and budgets below it; each opens Search pre-filtered. The
 * deal lives in the URL (project rule); the city is the chosen one (`useCity`).
 */
export default function Discover() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const deal = parseDeal(params.deal);
  const { city, isReady, choose } = useCity(params.city);
  const cityName = city.name;
  const [isPickingCity, setPickingCity] = useState(false);
  const [words, setWords] = useState('');
  const { isScrolled, scrolling } = useScrolled();
  const artWidth = Math.min(width, ART_MAX_SCREEN) * ART_SHARE;
  const artHeight = Math.round(artWidth * ART_SHAPE);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <View>
          <ScreenHeader
            tone="properties"
            leading="back"
            title="Properties"
            // Room for the villa under the switch.
            overlap={artHeight - 4}
            right={isReady ? <CityButton name={cityName} onPress={() => setPickingCity(true)} /> : undefined}
          >
            <Segmented
              options={LISTING_DEALS}
              selected={deal}
              onSelect={(next) => router.setParams({ deal: next })}
              accessibilityLabel="Deal type"
            />
          </ScreenHeader>
          <View style={[styles.art, { width: artWidth }]}>
            <CutOut name="villaCut" height={artHeight} />
          </View>
        </View>

        <View style={styles.search}>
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
        </View>

        {/* Wait for the city, so the shortcuts and localities are for the right place. */}
        {isReady ? (
          <>
            <View style={styles.sides}>
              <NoHomes deal={deal} cityName={cityName} onPickCity={() => setPickingCity(true)} />
            </View>
            <DiscoverBrowse deal={deal} cityName={cityName} citySlug={city.slug} />
          </>
        ) : null}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />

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
      style={({ pressed }) => [styles.place, { backgroundColor: c.overPhoto }, pressed && styles.pressed]}
    >
      <Icon name="pin" size={20} color={c.ink} />
      <Text style={[textStyles.rowTitle, styles.placeName, { color: c.ink }]}>{name}</Text>
      <Icon name="chevronDown" size={16} color={c.ink} />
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
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  placeName: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
  art: { position: 'absolute', right: 0, bottom: 0, pointerEvents: 'none' },
  // Over the villa's foot.
  search: { marginTop: -28, paddingHorizontal: pageEdge },
  sides: { paddingHorizontal: pageEdge },
});
