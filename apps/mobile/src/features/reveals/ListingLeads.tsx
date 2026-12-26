import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import {
  askedByCode,
  askedLabel,
  ownListingName,
  ownListingPrice,
} from '@/features/estate/myListings';
import { LinkRows } from '@/features/estate/SellParts';
import { OwnPhoto } from '@/features/estate/OwnPhoto';
import { useMyListings } from '@/features/estate/useListings';
import { useReceivedRevealCounts } from '@/features/reveals/useReveals';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The one home the leads page is kept to, and how many asked about it: the number its card showed. */
export function useListingLeads(userId: string | null, code: string | undefined) {
  const listings = useMyListings(code ? userId : null);
  const counts = useReceivedRevealCounts(code ? userId : null);
  return {
    listing: code ? listings.data?.find((each) => each.listingCode === code) : undefined,
    count: code ? askedByCode(counts.data)(code) : null,
    refetch: () => {
      void listings.refetch();
      void counts.refetch();
    },
  };
}

/** "2 people asked" in the bar, the status filter, and the home itself: photo, price and name. */
export function ListingLeadsTop({
  listing,
  count,
  filter,
}: {
  /** Undefined until the owner's list arrives, or when the address names none of theirs. */
  listing: Listing | undefined;
  count: number | null;
  filter: ReactNode;
}) {
  const c = useColors();
  const name = listing ? ownListingName(listing) : null;
  return (
    <View>
      <ScreenHeader
        leading="back"
        title={count === null ? 'Leads' : askedLabel(count)}
        subtitle={name ? `about ${name}` : 'about one of your listings'}
        below={filter}
      />
      {listing ? (
        <View style={styles.home}>
          <OverlapCard>
            <View style={styles.row}>
              <View style={styles.photo}>
                <OwnPhoto url={listing.coverImageUrl ?? null} isThumb />
              </View>
              <View style={styles.words}>
                <Text style={[textStyles.price, { color: c.ink }]}>{ownListingPrice(listing)}</Text>
                <Text style={[textStyles.body, { color: c.ink }]}>{name}</Text>
              </View>
            </View>
          </OverlapCard>
        </View>
      ) : null}
    </View>
  );
}

/** Why the count can be higher than the rows, and the way to every lead. */
export function ListingLeadsFoot({
  hasRows,
  total,
  onAll,
}: {
  hasRows: boolean;
  /** Every lead the account has, or null when that is not known. */
  total: number | null;
  onAll: () => void;
}) {
  const c = useColors();
  return (
    <View style={styles.foot}>
      {hasRows ? (
        <Text style={[textStyles.note, { color: c.muted }]}>
          The count on your listing includes buyers who chose not to share their details, so it can
          be higher than the leads here.
        </Text>
      ) : null}
      <LinkRows
        rows={[
          {
            title: 'All your leads',
            value: total ? `See all ${total}` : 'See all',
            onPress: onAll,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  home: { paddingHorizontal: pageEdge },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 64, height: 64, borderRadius: radius.control, overflow: 'hidden' },
  words: { flex: 1 },
  foot: { paddingHorizontal: pageEdge, paddingTop: 16, gap: 12 },
});
