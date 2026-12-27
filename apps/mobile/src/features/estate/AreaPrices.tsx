import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { CountTiles } from '@/features/ui/CountTiles';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { areaAsk, areaModel } from './areaModel';
import { Section } from './detail/parts';
import { getLocalityPlace } from './estate.client';
import { PriceBars } from './PriceBars';
import { EMPTY_FILTERS } from './searchFilters';
import { toRouteParams } from './searchRoute';

/**
 * "Prices in Keshwapur" on a home's page. Extra, not the point of the page: it
 * says nothing while loading, on an error, or where the server has too few
 * homes for a middle price.
 */
export function AreaPrices({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const ask = areaAsk(listing);
  const place = useQuery({
    queryKey: ['place', ask?.citySlug, ask?.localitySlug],
    queryFn: () => getLocalityPlace(ask?.citySlug ?? '', ask?.localitySlug ?? ''),
    enabled: ask !== null,
    staleTime: 60 * 60 * 1000,
  });
  const model = place.data ? areaModel(listing, place.data) : null;
  if (!model) return null;

  const seeAll = () => {
    const filters = { ...EMPTY_FILTERS, city: place.data?.city ?? listing.city, q: model.locality };
    const given = Object.entries(toRouteParams(listing.purpose, filters)).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    );
    router.dismissTo({ pathname: '/properties', params: Object.fromEntries(given) });
  };

  return (
    <Section title={`Prices in ${model.locality}`}>
      <View style={styles.stack}>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{model.headline}</Text>
          <Text style={[textStyles.bodySmall, { color: c.muted }]}>{model.about}</Text>
        </View>
        {model.own ? (
          <PriceBars
            bars={[
              { ...model.middle, label: model.middleLabel },
              { ...model.own, label: 'This home' },
            ]}
          />
        ) : (
          <Text style={[textStyles.pageTitle, { color: c.ink }]}>{model.middle.amount}</Text>
        )}
        <CountTiles tiles={model.counts} />
        <Text style={[textStyles.note, { color: c.muted }]}>{model.footnote}</Text>
        <Button label={`See all in ${model.locality}`} variant="secondary" onPress={seeAll} />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  words: { gap: 4 },
});
