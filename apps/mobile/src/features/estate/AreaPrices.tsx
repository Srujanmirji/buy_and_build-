import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { CountTiles } from '@/features/ui/CountTiles';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { areaAsk, areaModel } from './areaModel';
import { Section } from './detail/parts';
import { getLocalityPlace } from './estate.client';
import { EMPTY_FILTERS } from './searchFilters';
import { toRouteParams } from './searchRoute';

/** The taller of the two bars, as drawn. */
const BAR = 150;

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
        <View style={[styles.panel, { backgroundColor: c.propertiesPale }]}>
          <Text style={[textStyles.title, { color: c.ink }]}>{model.headline}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>{model.about}</Text>
          {model.own ? (
            <View
              style={[styles.bars, { borderColor: c.ink }]}
              accessible
              accessibilityLabel={`${model.middleLabel} ${model.middle.amount}, this home ${model.own.amount}`}
            >
              {[
                { ...model.middle, label: model.middleLabel, color: c.propertiesStep2 },
                { ...model.own, label: 'This home', color: c.properties },
              ].map((bar) => (
                <View key={bar.label} style={styles.column}>
                  <Text style={[textStyles.titleSmall, { color: c.ink }]}>{bar.amount}</Text>
                  <Text style={[textStyles.note, { color: c.ink }]}>{bar.label}</Text>
                  <View
                    style={[
                      styles.bar,
                      {
                        backgroundColor: bar.color,
                        height:
                          (BAR * scale * bar.paise) /
                          Math.max(model.middle.paise, model.own?.paise ?? 0),
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          ) : (
            <Text style={[textStyles.pageTitle, { color: c.ink }]}>{model.middle.amount}</Text>
          )}
        </View>
        <CountTiles tiles={model.counts} />
        <Text style={[textStyles.note, { color: c.muted }]}>{model.footnote}</Text>
        <Button label={`See all in ${model.locality}`} variant="secondary" onPress={seeAll} />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  panel: { padding: 18, gap: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 10,
    borderBottomWidth: 2,
  },
  column: { flex: 1 },
  bar: { marginTop: 8, borderTopLeftRadius: radius.segment, borderTopRightRadius: radius.segment },
});
