import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import type { IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PhotoTile } from '@/features/ui/PhotoTile';
import { PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { dealSearch, type ListingDeal } from './deals';
import { IconRow } from './IconRow';
import { IconTile } from './IconTile';
import { NoteCard } from './NoteCard';
import { openSearch } from './openSearch';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, type SearchFilters } from './searchFilters';
import { BUDGET_WORDS } from './searchResults';
import { useCityPlace } from './useListings';

/** How many localities "Popular in" lists, before the page of areas. */
const POPULAR_LIMIT = 5;
/** Height over width, as drawn on the 412 wide board. */
const WIDE = 196 / 372;
const TALL = 244 / 180;
const SHORT = 128 / 180;

/** One way into Search: a photo tile when it has a photo, otherwise a white box with an icon. */
interface Way {
  label: string;
  patch: Partial<SearchFilters>;
  photo?: number | null;
  icon?: IconName;
}

const APARTMENTS: Way = {
  label: 'Apartments',
  patch: { propertyTypes: ['apartment'] },
  photo: PICTURES.apartment,
};
const VILLAS: Way = {
  label: 'Villas and houses',
  patch: { propertyTypes: ['villa', 'independent_house'] },
  photo: PICTURES.villa,
};
const FLOORS: Way = {
  label: 'Builder floors',
  patch: { propertyTypes: ['builder_floor'] },
  icon: 'floors',
};
const OFFICES: Way = {
  label: 'Offices',
  patch: { propertyTypes: ['commercial_office'] },
  photo: PICTURES.commercial_office,
  icon: 'building',
};

/**
 * Each deal's ways in, in the product's own types. Only Buy is drawn; the rest
 * follow its shape. PG boxes use what the API filters by (who it's for, meals).
 */
const TYPES: Record<ListingDeal, { title: string; wide?: Way; tall?: Way; rest: readonly Way[] }> =
  {
    buy: {
      title: 'By type',
      wide: APARTMENTS,
      tall: VILLAS,
      rest: [
        { label: 'Plots', patch: { propertyTypes: PLOT_TYPES }, photo: PICTURES.plot },
        FLOORS,
      ],
    },
    rent: {
      title: 'By type',
      wide: APARTMENTS,
      tall: VILLAS,
      rest: [
        FLOORS,
        {
          label: 'Serviced apartments',
          patch: { propertyTypes: ['serviced_apartment'] },
          icon: 'building',
        },
      ],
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
      wide: OFFICES,
      rest: [
        { label: 'Shops', patch: { propertyTypes: ['commercial_shop'] }, icon: 'shop' },
        {
          label: 'Warehouses',
          patch: { propertyTypes: ['warehouse', 'industrial'] },
          icon: 'warehouse',
        },
        { label: 'Hospitality', patch: { propertyTypes: ['hospitality'] }, icon: 'bed' },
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
      <View style={styles.section}>
        <SectionTitle title={TYPES[deal].title} />
        {/* A deal's own columns are measured afresh. */}
        <TypeTiles key={deal} deal={deal} onOpen={open} />
      </View>

      <View style={styles.section}>
        <SectionTitle title={BUDGET_TITLE[deal]} />
        <View style={styles.bars}>
          <BudgetBars
            bars={BUDGETS[base.purpose].map((band) => ({
              ...(BUDGET_WORDS[band.id] ?? { label: band.label }),
              onPress: () => open({ budget: band.id }),
            }))}
          />
        </View>
        {/* Commercial is for sale by default; renting one is its own way in. */}
        {deal === 'commercial' ? (
          <View style={styles.forRent}>
            <Chip
              label="For rent"
              isSelected={false}
              onPress={() => open({ propertyTypes: COMMERCIAL_TYPES }, 'rent')}
            />
          </View>
        ) : null}
      </View>

      {citySlug ? (
        <PopularLocalities
          citySlug={citySlug}
          cityName={cityName}
          onOpen={(q) => open({ q })}
          onAreas={
            deal === 'buy' || deal === 'rent'
              ? () => router.push({ pathname: '/areas', params: { deal } })
              : undefined
          }
        />
      ) : null}

      {deal === 'buy' || deal === 'rent' ? (
        <View style={styles.section}>
          <SectionTitle title="For your work" />
          <View style={styles.tiles}>
            <TilePairs ways={[OFFICES, ...TYPES.commercial.rest]} onOpen={open} />
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <NoteCard
          title="Cannot find it?"
          message="Tell us your need. Owners reply to you."
          action={
            <Button
              label="Tell us"
              variant="dark"
              size="small"
              onPress={() => router.push('/requirements/form')}
            />
          }
        />
      </View>
    </>
  );
}

function inPairs<T>(items: readonly T[]): T[][] {
  return items
    .filter((_, index) => index % 2 === 0)
    .map((_, row) => items.slice(row * 2, row * 2 + 2));
}

function TilePairs({
  ways,
  onOpen,
}: {
  ways: readonly Way[];
  onOpen: (patch: Partial<SearchFilters>) => void;
}) {
  return (
    <View style={styles.stack}>
      {inPairs(ways).map((row) => (
        <View key={row[0]?.label} style={styles.columns}>
          {row.map(({ label, icon, patch }) => (
            <View key={label} style={styles.column}>
              <IconTile icon={icon ?? 'home'} label={label} onPress={() => onOpen(patch)} />
            </View>
          ))}
          {row.length === 1 ? <View style={styles.column} /> : null}
        </View>
      ))}
    </View>
  );
}

function TypeTiles({
  deal,
  onOpen,
}: {
  deal: ListingDeal;
  onOpen: (patch: Partial<SearchFilters>) => void;
}) {
  const { width } = useWindowDimensions();
  const { wide, tall, rest } = TYPES[deal];
  const half = (width - pageEdge * 2 - 10) / 2;
  // The tall tile grows with the column beside it (large text, a narrow phone), so both end level.
  const [beside, setBeside] = useState({ half: 0, height: 0 });
  const tallRatio = beside.half === half ? Math.max(TALL, beside.height / half) : TALL;
  const tile = (way: Way, ratio: number) => (
    <PhotoTile
      key={way.label}
      photo={way.photo ?? null}
      label={way.label}
      ratio={ratio}
      onPress={() => onOpen(way.patch)}
    />
  );
  const box = (way: Way) => (
    <IconTile
      key={way.label}
      icon={way.icon ?? 'home'}
      label={way.label}
      onPress={() => onOpen(way.patch)}
    />
  );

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
        <TilePairs ways={rest} onOpen={onOpen} />
      )}
    </View>
  );
}

function PopularLocalities({
  citySlug,
  cityName,
  onOpen,
  onAreas,
}: {
  citySlug: string;
  cityName: string;
  onOpen: (locality: string) => void;
  /** Left out where the middle prices would not be of this kind of place. */
  onAreas?: () => void;
}) {
  const c = useColors();
  const place = useCityPlace(citySlug);
  const localities = (place.data?.localities ?? []).slice(0, POPULAR_LIMIT);
  const hasFailed = place.isError && place.data === undefined;

  // Loading, or no localities with enough listings yet: nothing, rather than an empty heading or a skeleton that jumps.
  if (!hasFailed && localities.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle
        title={`Popular in ${cityName}`}
        action={
          onAreas && {
            label: 'See prices',
            accessibilityLabel: 'See prices by area',
            onPress: onAreas,
          }
        }
      />
      <OverlapCard>
        {hasFailed ? (
          <View accessibilityRole="alert">
            <Text style={[textStyles.body, { color: c.ink }]}>Couldn’t load localities.</Text>
            <TextLink label="Try again" variant="strong" onPress={() => void place.refetch()} />
          </View>
        ) : (
          <>
            {localities.map(({ slug, name, total }) => (
              // The total counts homes for sale and for rent together, so it says so.
              <IconRow
                key={slug}
                icon="pin"
                title={name}
                note={`${total} to buy or rent`}
                onPress={() => onOpen(name)}
              />
            ))}
            <IconRow icon="grid" title="All areas" onPress={() => onOpen('')} />
          </>
        )}
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 20, paddingHorizontal: pageEdge },
  tiles: { marginTop: 10, gap: 10 },
  columns: { flexDirection: 'row', gap: 10 },
  column: { flex: 1 },
  stack: { gap: 10 },
  bars: { marginTop: 10 },
  forRent: { marginTop: 12 },
});
