import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { dealSearch, type ListingDeal } from './deals';
import { openSearch } from './openSearch';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, type SearchFilters } from './searchFilters';
import { useCityPlace } from './useListings';

/** How many localities "Popular in" lists; the rest are a search away. */
const POPULAR_LIMIT = 5;

interface TypeTile {
  label: string;
  icon: IconName;
  patch: Partial<SearchFilters>;
}

/**
 * Each deal's tiles (screen 2), in the product's own types: "Villa or
 * independent house" is one type, so it is one tile. PG tiles use what the API
 * filters by (who it's for, meals); co-living has no field, so no tile.
 */
const TYPE_TILES: Record<ListingDeal, readonly TypeTile[]> = {
  buy: [
    { label: 'Apartments', icon: 'building', patch: { propertyTypes: ['apartment'] } },
    { label: 'Villas and houses', icon: 'house', patch: { propertyTypes: ['villa'] } },
    { label: 'Builder floors', icon: 'blocks', patch: { propertyTypes: ['builder_floor'] } },
    { label: 'Plots', icon: 'area', patch: { propertyTypes: PLOT_TYPES } },
  ],
  rent: [
    { label: 'Apartments', icon: 'building', patch: { propertyTypes: ['apartment'] } },
    { label: 'Villas and houses', icon: 'house', patch: { propertyTypes: ['villa'] } },
    { label: 'Builder floors', icon: 'blocks', patch: { propertyTypes: ['builder_floor'] } },
    { label: 'Serviced apartments', icon: 'key', patch: { propertyTypes: ['serviced_apartment'] } },
  ],
  pg: [
    { label: 'For men', icon: 'user', patch: { pgFor: 'men' } },
    { label: 'For women', icon: 'user', patch: { pgFor: 'women' } },
    { label: 'Meals included', icon: 'check', patch: { hasMeals: true } },
  ],
  commercial: [
    { label: 'Offices', icon: 'briefcase', patch: { propertyTypes: ['commercial_office'] } },
    { label: 'Shops', icon: 'box', patch: { propertyTypes: ['commercial_shop'] } },
    { label: 'Warehouses', icon: 'blocks', patch: { propertyTypes: ['warehouse', 'industrial'] } },
    { label: 'Hospitality', icon: 'bed', patch: { propertyTypes: ['hospitality'] } },
  ],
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

/** Discover's ways in (screen 2): budget, type and locality, each opening Search pre-filtered. */
export function DiscoverBrowse({ deal, cityName, citySlug }: DiscoverBrowseProps) {
  const c = useColors();
  const base = dealSearch(deal, cityName);
  const open = (patch: Partial<SearchFilters>, purpose = base.purpose) =>
    openSearch(purpose, { ...base.filters, ...patch });

  return (
    <View style={styles.sections}>
      <Section title={BUDGET_TITLE[deal]}>
        <View style={styles.chips}>
          {BUDGETS[base.purpose].map((band) => (
            <Chip key={band.id} label={band.label} isSelected={false} onPress={() => open({ budget: band.id })} />
          ))}
          {/* Commercial is for sale by default; renting one is its own way in, as on the board. */}
          {deal === 'commercial' ? (
            <Chip label="For rent" isSelected={false} onPress={() => open({ propertyTypes: COMMERCIAL_TYPES }, 'rent')} />
          ) : null}
        </View>
      </Section>

      <Section title={deal === 'pg' ? "Who it's for" : 'By type'}>
        <View style={styles.tiles}>
          {TYPE_TILES[deal].map((tile) => (
            <Pressable
              key={tile.label}
              onPress={() => open(tile.patch)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.border : c.surfaceDim }]}
            >
              <Icon name={tile.icon} size={24} color={c.actionText} />
              <Text style={[textStyles.headline, styles.tileLabel, { color: c.ink }]}>{tile.label}</Text>
            </Pressable>
          ))}
        </View>
      </Section>

      {citySlug ? <PopularLocalities citySlug={citySlug} cityName={cityName} onOpen={(q) => open({ q })} /> : null}
    </View>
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

  // A short list: loading shows nothing rather than a skeleton that jumps.
  if (place.isPending) return null;
  if (place.isError) {
    return (
      <Section title={`Popular in ${cityName}`}>
        <Pressable onPress={() => void place.refetch()} accessibilityRole="button" style={styles.row}>
          <Text style={[textStyles.body, styles.rowLabel, { color: c.muted }]}>{"Couldn't load localities."}</Text>
          <Text style={[textStyles.headline, { color: c.actionText }]}>Try again</Text>
        </Pressable>
      </Section>
    );
  }
  // No localities with enough listings yet: say nothing rather than an empty heading.
  if (localities.length === 0) return null;

  return (
    <Section title={`Popular in ${cityName}`}>
      <View>
        {localities.map((locality) => (
          <Pressable
            key={locality.slug}
            onPress={() => onOpen(locality.name)}
            accessibilityRole="link"
            style={({ pressed }) => [styles.row, { borderBottomColor: c.border }, pressed && { backgroundColor: c.surfaceDim }]}
          >
            <Text style={[textStyles.headline, styles.rowLabel, { color: c.ink }]}>{locality.name}</Text>
            <Icon name="arrow" size={18} color={c.muted} />
          </Pressable>
        ))}
      </View>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <Text style={[textStyles.section, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 22 },
  section: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  tileLabel: { flexShrink: 1 },
  row: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { flex: 1 },
});
