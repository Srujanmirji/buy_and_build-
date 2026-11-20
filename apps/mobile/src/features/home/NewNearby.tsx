import type { ReactElement } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { ListingSmallCard } from '@/features/estate/ListingSmallCard';
import { useListings } from '@/features/estate/useListings';
import { ProjectSmallCard } from '@/features/projects/ProjectSmallCard';
import { useProjects } from '@/features/projects/useProjects';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { dealSearch } from '@/features/estate/deals';
import type { HomeDeal } from './homeDeals';

/** A carousel, not a list: the rest is one tap away on See all. */
const CAROUSEL_LIMIT = 10;
const CARD_GAP = 12;

export interface NewNearbyProps {
  deal: HomeDeal;
  /** '' covers every city. */
  cityName: string;
  onSeeAll: () => void;
}

/**
 * "New in Dharwad" (screen 1): the newest live listings for the chosen deal
 * and city, or the newest projects for Projects. Four states, as every list
 * (project rule): loading skeleton, error with Try again, empty, filled.
 */
export function NewNearby({ deal, cityName, onSeeAll }: NewNearbyProps) {
  const c = useColors();
  const isProjects = deal === 'projects';
  const search = dealSearch(isProjects ? 'buy' : deal, cityName);
  const listings = useListings(search.purpose, search.filters, !isProjects);
  const projects = useProjects(cityName, isProjects);
  const query = isProjects ? projects : listings;
  const where = cityName || 'your area';
  const noun = isProjects ? 'projects' : 'homes';

  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <Text style={[textStyles.section, styles.title, { color: c.ink }]} accessibilityRole="header">
          {isProjects ? `New projects in ${where}` : `New in ${where}`}
        </Text>
        {/* No project list screen yet, so Projects has no See all (DESIGN.md, 2026-11-20). */}
        {isProjects ? null : (
          <Pressable onPress={onSeeAll} accessibilityRole="link" hitSlop={8} style={styles.seeAll}>
            <Text style={[textStyles.headline, { color: c.actionText }]}>See all</Text>
          </Pressable>
        )}
      </View>

      {query.isPending ? (
        <LoadingSkeleton label={`Loading ${noun}`} variant="small" count={2} />
      ) : query.isError ? (
        <ScreenState
          kind="error"
          title={`Couldn't load new ${noun}`}
          // Plain words (screen 22): a network failure's own text is for developers.
          message="Check your connection, then try again."
          action={{ label: 'Try again', onPress: () => void query.refetch() }}
        />
      ) : isProjects ? (
        <Carousel
          items={(projects.data?.items ?? []).slice(0, CAROUSEL_LIMIT)}
          keyOf={(project) => project.projectCode}
          render={(project) => <ProjectSmallCard project={project} />}
          empty={`No new projects in ${where} yet.`}
        />
      ) : (
        <Carousel
          items={(listings.data?.items ?? []).slice(0, CAROUSEL_LIMIT)}
          keyOf={(listing) => listing.listingCode}
          render={(listing) => <ListingSmallCard listing={listing} />}
          empty={`No new homes in ${where} for this yet. Try another deal or city.`}
        />
      )}
    </View>
  );
}

function Carousel<T>({
  items,
  keyOf,
  render,
  empty,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  render: (item: T) => ReactElement;
  empty: string;
}) {
  const c = useColors();
  if (items.length === 0) {
    return <Text style={[textStyles.subheadline, { color: c.muted }]}>{empty}</Text>;
  }
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={keyOf}
      renderItem={({ item }) => render(item)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      // Full-bleed to the right edge, as the design lets the next card peek in.
      style={styles.bleed}
    />
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flexShrink: 1 },
  seeAll: { minHeight: minTouch, justifyContent: 'center' },
  row: { gap: CARD_GAP, paddingRight: 16 },
  bleed: { marginRight: -16 },
});
