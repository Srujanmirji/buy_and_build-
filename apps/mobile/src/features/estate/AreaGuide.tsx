import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PlaceSummary } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ListingPurpose } from './estate.client';
import { openSearch } from './openSearch';
import { PriceBars } from './PriceBars';
import { EMPTY_FILTERS } from './searchFilters';
import { useCityPlace, useLocalityPlaces } from './useListings';

/** Each of these is a request of its own, for its middle price and a photo. */
const PRICED_AREAS = 5;
const SHOWN_AREAS = 20;

/** A city's areas (board CityGuide): what they ask, then each with its count, opening Search there. */
export function AreaGuide({
  purpose,
  city,
}: {
  purpose: ListingPurpose;
  city: { name: string; slug: string | null };
}) {
  const c = useColors();
  const place = useCityPlace(city.slug);
  const areas = (place.data?.localities ?? []).slice(0, SHOWN_AREAS);
  const details = useLocalityPlaces(
    city.slug,
    areas.slice(0, PRICED_AREAS).map(({ slug }) => slug),
  );
  const open = (q: string) => openSearch(purpose, { ...EMPTY_FILTERS, city: city.name, q });
  const isSale = purpose === 'sale';
  const middle = (area: PlaceSummary | null | undefined) =>
    isSale ? area?.medianPricePerSqftPaise : area?.medianMonthlyRentPaise;

  if (place.isError && !place.data) {
    return (
      <LoadFailed
        title="Couldn’t load the areas"
        error={place.error}
        onRetry={() => void place.refetch()}
      />
    );
  }
  if (city.slug !== null && place.isPending)
    return (
      <View style={styles.page}>
        <LoadingSkeleton variant="row" count={4} label="Loading areas" />
      </View>
    );
  const matching = isSale ? place.data?.saleCount : place.data?.rentCount;
  if (areas.length === 0) {
    return (
      <ScreenState
        kind="empty"
        icon="pin"
        title={`No areas in ${city.name} yet`}
        message="An area shows here once enough homes are listed in it."
        action={{ label: `See all in ${city.name}`, onPress: () => open('') }}
      />
    );
  }

  const bars = areas
    .flatMap(({ name }, index) => {
      const paise = middle(details[index]);
      return paise
        ? [{ label: name, paise, amount: formatINR(Math.round(paise / 100) * 100) }]
        : [];
    })
    .sort((a, b) => b.paise - a.paise);

  return (
    <View style={styles.page}>
      {bars.length > 0 ? (
        <OverlapCard>
          <View style={styles.prices}>
            <SectionTitle title={isSale ? 'What a sq ft costs' : 'What a month costs'} />
            <PriceBars bars={bars} />
            <Text style={[textStyles.note, { color: c.muted }]}>
              {`The middle asking ${isSale ? 'price' : 'rent'} of what is listed there now. Every size and type is counted together.`}
            </Text>
          </View>
        </OverlapCard>
      ) : null}
      <SectionTitle title={`Areas in ${city.name}`} />
      {areas.map(({ slug, name, total }, index) => {
        const photo = details[index]?.listings.find((listing) => listing.coverImageUrl);
        // The total counts homes for sale and for rent together, so it says so.
        const count = `${total} to buy or rent`;
        return (
          <Pressable
            key={slug}
            onPress={() => open(name)}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${count}`}
            style={({ pressed }) => [
              styles.area,
              { backgroundColor: c.page },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.photo}>
              <Photo source={imageUri(photo?.coverImageUrl, API_BASE_URL)} fallbackIcon="pin" />
            </View>
            <View style={styles.words}>
              <Text style={[textStyles.titleSmall, { color: c.ink }]}>{name}</Text>
              <Text style={[textStyles.body, { color: c.ink }]}>{count}</Text>
            </View>
          </Pressable>
        );
      })}
      <Button
        label={matching ? `See all ${matching}` : 'See all'}
        accessibilityLabel={`See all${matching ? ` ${matching}` : ''} in ${city.name}`}
        onPress={() => open('')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, paddingTop: 12, paddingHorizontal: pageEdge },
  prices: { gap: 12, paddingVertical: 10 },
  area: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  photo: {
    width: 92,
    height: 92,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1, gap: 4 },
  pressed: { opacity: 0.75 },
});
