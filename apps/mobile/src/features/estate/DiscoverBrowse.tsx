import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Chip } from '@/features/ui/Chip';
import { Icon, type IconName } from '@/features/ui/Icon';
import { PhotoTile } from '@/features/ui/PhotoTile';
import { PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { minTouch, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { dealSearch, type ListingDeal } from './deals';
import { openSearch } from './openSearch';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, type SearchFilters } from './searchFilters';
import { BUDGET_WORDS } from './searchResults';
import { useCityPlace } from './useListings';

/** How many localities "Popular in" lists; "All areas" is the sixth box. */
const POPULAR_LIMIT = 5;
/** Height over width, as drawn on the 412 wide board. */
const WIDE = 196 / 372;
const TALL = 244 / 180;
const SHORT = 128 / 180;

/** One way into Search: a photo tile when it has a photo, otherwise a tinted box with an icon. */
interface Way {
  label: string;
  patch: Partial<SearchFilters>;
  photo?: number | null;
  icon?: IconName;
}

const APARTMENTS: Way = { label: 'Apartments', patch: { propertyTypes: ['apartment'] }, photo: PICTURES.apartment };
const VILLAS: Way = {
  label: 'Villas and houses',
  patch: { propertyTypes: ['villa', 'independent_house'] },
  photo: PICTURES.villa,
};
const FLOORS: Way = { label: 'Builder floors', patch: { propertyTypes: ['builder_floor'] }, icon: 'floors' };

/**
 * Each deal's ways in, in the product's own types. Only Buy is drawn; the rest
 * follow its shape. PG boxes use what the API filters by (who it's for, meals).
 */
const TYPES: Record<ListingDeal, { title: string; wide?: Way; tall?: Way; rest: readonly Way[] }> = {
  buy: {
    title: 'By type',
    wide: APARTMENTS,
    tall: VILLAS,
    rest: [{ label: 'Plots', patch: { propertyTypes: PLOT_TYPES }, photo: PICTURES.plot }, FLOORS],
  },
  rent: {
    title: 'By type',
    wide: APARTMENTS,
    tall: VILLAS,
    rest: [FLOORS, { label: 'Serviced apartments', patch: { propertyTypes: ['serviced_apartment'] }, icon: 'building' }],
  },
  pg: {
    title: 'Who it’s for',
    rest: [
      { label: 'For men', patch: { pgFor: 'men' }, icon: 'user' },
      { label: 'For women', patch: { pgFor: 'women' }, icon: 'user' },
      { label: 'Meals included', patch: { hasMeals: true }, icon: 'meals' },
    ],
  },
  commercial: {
    title: 'By type',
    wide: { label: 'Offices', patch: { propertyTypes: ['commercial_office'] }, photo: PICTURES.commercial_office },
    rest: [
      { label: 'Shops', patch: { propertyTypes: ['commercial_shop'] }, icon: 'shop' },
      { label: 'Warehouses', patch: { propertyTypes: ['warehouse', 'industrial'] }, icon: 'warehouse' },
      { label: 'Hospitality', patch: { propertyTypes: ['hospitality'] }, icon: 'building' },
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

  return (
    <>
      <View style={styles.types}>
        <Title title={TYPES[deal].title} />
        {/* A deal's own columns are measured afresh. */}
        <TypeTiles key={deal} deal={deal} onOpen={open} />
      </View>

      <View style={styles.budget}>
        <Title title={BUDGET_TITLE[deal]} />
        <View style={styles.bars}>
          <BudgetBars
            sides={10}
            step={28}
            bars={BUDGETS[base.purpose].map((band) => ({
              ...(BUDGET_WORDS[band.id] ?? { label: band.label }),
              onPress: () => open({ budget: band.id }),
            }))}
          />
        </View>
        {/* Commercial is for sale by default; renting one is its own way in. */}
        {deal === 'commercial' ? (
          <View style={styles.forRent}>
            <Chip label="For rent" isSelected={false} onPress={() => open({ propertyTypes: COMMERCIAL_TYPES }, 'rent')} />
          </View>
        ) : null}
      </View>

      {citySlug ? <PopularLocalities citySlug={citySlug} cityName={cityName} onOpen={(q) => open({ q })} /> : null}
    </>
  );
}

/** A section's title in the 48 high row page 2 gives it. */
function Title({ title }: { title: string }) {
  return (
    <View style={styles.titleRow}>
      <SectionTitle title={title} />
    </View>
  );
}

function inPairs<T>(items: readonly T[]): T[][] {
  return items.filter((_, index) => index % 2 === 0).map((_, row) => items.slice(row * 2, row * 2 + 2));
}

function TypeTiles({ deal, onOpen }: { deal: ListingDeal; onOpen: (patch: Partial<SearchFilters>) => void }) {
  const { width } = useWindowDimensions();
  const { wide, tall, rest } = TYPES[deal];
  const half = (width - pageEdge * 2 - 12) / 2;
  // The tall tile grows with the column beside it (large text, a narrow phone), so both end level.
  const [beside, setBeside] = useState({ half: 0, height: 0 });
  const tallRatio = beside.half === half ? Math.max(TALL, beside.height / half) : TALL;
  const tile = (way: Way, ratio: number) => (
    <PhotoTile key={way.label} photo={way.photo ?? null} label={way.label} ratio={ratio} onPress={() => onOpen(way.patch)} />
  );
  const box = (way: Way) => <IconBox key={way.label} way={way} onPress={() => onOpen(way.patch)} />;

  return (
    <View style={styles.tiles}>
      {wide ? tile(wide, WIDE) : null}
      {tall ? (
        <View style={styles.columns}>
          <View style={styles.column}>{tile(tall, tallRatio)}</View>
          <View
            style={[styles.column, styles.stack]}
            onLayout={({ nativeEvent }) => setBeside({ half, height: nativeEvent.layout.height })}
          >
            {rest.map((way) => (way.photo ? tile(way, SHORT) : box(way)))}
          </View>
        </View>
      ) : (
        <View style={styles.stack}>
          {inPairs(rest).map((row) => (
            <View key={row[0]?.label} style={styles.columns}>
              {row.map((way) => (
                <View key={way.label} style={styles.column}>
                  {box(way)}
                </View>
              ))}
              {row.length === 1 ? <View style={styles.column} /> : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function IconBox({ way, onPress }: { way: Way; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={way.label}
      style={({ pressed }) => [styles.box, { backgroundColor: c.propertiesPale, borderColor: c.line }, pressed && styles.pressed]}
    >
      <Icon name={way.icon ?? 'home'} size={40} color={c.ink} />
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{way.label}</Text>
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

  const boxes = [
    ...localities.map((locality) => ({ key: locality.slug, label: locality.name, q: locality.name })),
    { key: 'all-areas', label: 'All areas', q: '' },
  ];
  // Two to a row; an odd last one keeps its half.
  const rows = inPairs(boxes);

  return (
    <View style={[styles.popular, { backgroundColor: c.propertiesPale }]}>
      <Title title={`Popular in ${cityName}`} />
      {hasFailed ? (
        <View accessibilityRole="alert">
          <Text style={[textStyles.body, { color: c.ink }]}>Couldn’t load localities.</Text>
          <TextLink label="Try again" variant="strong" onPress={() => void place.refetch()} />
        </View>
      ) : (
        <View style={styles.localities}>
          {rows.map((row) => (
            <View key={row[0]?.key} style={styles.pair}>
              {row.map((box) => (
                <Locality key={box.key} label={box.label} isAll={box.q === ''} onPress={() => onOpen(box.q)} />
              ))}
              {row.length === 1 ? <View style={styles.column} /> : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function Locality({ label, isAll, onPress }: { label: string; isAll: boolean; onPress: () => void }) {
  const c = useColors();
  const color = isAll ? c.onInk : c.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.locality, { backgroundColor: isAll ? c.ink : c.page }, pressed && styles.pressed]}
    >
      <Icon name={isAll ? 'grid' : 'pin'} size={20} color={color} />
      <Text style={[textStyles.labelSmall, styles.shrink, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  types: { paddingTop: 28, paddingHorizontal: pageEdge },
  budget: { paddingTop: 36, paddingHorizontal: pageEdge },
  titleRow: { minHeight: minTouch, justifyContent: 'center' },
  tiles: { marginTop: 6, gap: 12 },
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1 },
  stack: { gap: 12 },
  box: {
    flexGrow: 1,
    minHeight: 104 * scale,
    justifyContent: 'space-between',
    gap: 8,
    padding: 14,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  bars: { marginTop: 8 },
  forRent: { marginTop: 16 },
  popular: { marginTop: 40, paddingTop: 22, paddingBottom: 28, paddingHorizontal: pageEdge },
  localities: { marginTop: 8, gap: 8 },
  pair: { flexDirection: 'row', gap: 8 },
  locality: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
