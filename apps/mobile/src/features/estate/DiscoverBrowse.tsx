import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { dealSearch, type ListingDeal } from './deals';
import { openSearch } from './openSearch';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, type SearchFilters } from './searchFilters';
import { useCityPlace } from './useListings';

/** How many localities "Popular in" lists; the rest are a search away. */
const POPULAR_LIMIT = 5;

interface TypeRow {
  label: string;
  patch: Partial<SearchFilters>;
}
interface TypeTile extends TypeRow {
  photo: number;
  /** The design's two widths, 168 and 192. */
  width: number;
}

const HOME_TILES: readonly TypeTile[] = [
  {
    label: 'Apartments',
    patch: { propertyTypes: ['apartment'] },
    photo: require('../../../assets/home/type-apartments.jpg'),
    width: 168,
  },
  {
    label: 'Villas and houses',
    patch: { propertyTypes: ['villa', 'independent_house'] },
    photo: require('../../../assets/home/type-villas.jpg'),
    width: 192,
  },
];
const BUILDER_FLOORS: TypeRow = { label: 'Builder floors', patch: { propertyTypes: ['builder_floor'] } };

/**
 * Each deal's ways in, in the product's own types: "Villa or independent
 * house" is one type, so it is one tile. The design has photos for homes only;
 * PG and Commercial are rows. PG rows use what the API filters by (who it's
 * for, meals); co-living has no field, so no row.
 */
const TYPES: Record<ListingDeal, { title: string; tiles?: readonly TypeTile[]; rows: readonly TypeRow[] }> = {
  buy: {
    title: 'By type',
    tiles: HOME_TILES,
    rows: [BUILDER_FLOORS, { label: 'Plots', patch: { propertyTypes: PLOT_TYPES } }],
  },
  rent: {
    title: 'By type',
    tiles: HOME_TILES,
    rows: [BUILDER_FLOORS, { label: 'Serviced apartments', patch: { propertyTypes: ['serviced_apartment'] } }],
  },
  pg: {
    title: 'Who it’s for',
    rows: [
      { label: 'For men', patch: { pgFor: 'men' } },
      { label: 'For women', patch: { pgFor: 'women' } },
      { label: 'Meals included', patch: { hasMeals: true } },
    ],
  },
  commercial: {
    title: 'By type',
    rows: [
      { label: 'Offices', patch: { propertyTypes: ['commercial_office'] } },
      { label: 'Shops', patch: { propertyTypes: ['commercial_shop'] } },
      { label: 'Warehouses', patch: { propertyTypes: ['warehouse', 'industrial'] } },
      { label: 'Hospitality', patch: { propertyTypes: ['hospitality'] } },
    ],
  },
};

const BUDGET_TITLE: Record<ListingDeal, string> = {
  buy: 'By budget',
  rent: 'Monthly rent',
  pg: 'Rent per bed',
  commercial: 'By budget',
};

export interface DiscoverBrowseProps {
  deal: ListingDeal;
  cityName: string;
  citySlug: string | null;
}

/** Discover's ways in: type, budget and locality, each opening Search pre-filtered. */
export function DiscoverBrowse({ deal, cityName, citySlug }: DiscoverBrowseProps) {
  const base = dealSearch(deal, cityName);
  const open = (patch: Partial<SearchFilters>, purpose = base.purpose) =>
    openSearch(purpose, { ...base.filters, ...patch });
  const { title, tiles, rows } = TYPES[deal];

  return (
    <>
      <View style={styles.section}>
        <SectionTitle title={title} />
        {tiles ? (
          <View style={styles.tiles}>
            {tiles.map((tile) => (
              <Tile key={tile.label} tile={tile} onPress={() => open(tile.patch)} />
            ))}
          </View>
        ) : null}
        <View style={styles.rows}>
          {rows.map((row) => (
            <DisclosureRow key={row.label} title={row.label} size="medium" onPress={() => open(row.patch)} />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionTitle title={BUDGET_TITLE[deal]} />
        <View style={styles.chips}>
          {BUDGETS[base.purpose].map((band) => (
            <Chip key={band.id} label={band.label} isSelected={false} onPress={() => open({ budget: band.id })} />
          ))}
          {/* Commercial is for sale by default; renting one is its own way in. */}
          {deal === 'commercial' ? (
            <Chip label="For rent" isSelected={false} onPress={() => open({ propertyTypes: COMMERCIAL_TYPES }, 'rent')} />
          ) : null}
        </View>
      </View>

      {citySlug ? <PopularLocalities citySlug={citySlug} cityName={cityName} onOpen={(q) => open({ q })} /> : null}
    </>
  );
}

function Tile({ tile, onPress }: { tile: TypeTile; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tile.label}
      style={({ pressed }) => [{ flex: tile.width }, pressed && styles.pressed]}
    >
      <View style={styles.tilePhoto}>
        <Photo source={tile.photo} />
      </View>
      <Text style={[textStyles.heading, styles.tileLabel, { color: c.ink }]}>{tile.label}</Text>
    </Pressable>
  );
}

function PopularLocalities({
  citySlug,
  cityName,
  onOpen,
}: {
  citySlug: string;
  cityName: string;
  onOpen: (locality: string) => void;
}) {
  const c = useColors();
  const place = useCityPlace(citySlug);
  const localities = (place.data?.localities ?? []).slice(0, POPULAR_LIMIT);
  const hasFailed = place.isError && place.data === undefined;

  // Loading, or no localities with enough listings yet: nothing, rather than an empty heading or a skeleton that jumps.
  if (!hasFailed && localities.length === 0) return null;

  return (
    <View style={styles.popular}>
      <SectionTitle title={`Popular in ${cityName}`} variant="group" />
      {hasFailed ? (
        <View accessibilityRole="alert">
          <Text style={[textStyles.body, { color: c.ink }]}>Couldn’t load localities.</Text>
          <TextLink label="Try again" variant="strong" onPress={() => void place.refetch()} />
        </View>
      ) : (
        <View style={styles.localities}>
          {localities.map((locality) => (
            <DisclosureRow key={locality.slug} title={locality.name} size="large" onPress={() => onOpen(locality.name)} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 44 },
  tiles: { marginTop: 16, flexDirection: 'row', gap: 12 },
  tilePhoto: { height: 280, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  tileLabel: { marginTop: 14 },
  rows: { marginTop: 12 },
  chips: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  popular: { paddingTop: 48 },
  localities: { marginTop: 4 },
  pressed: { opacity: 0.75 },
});
