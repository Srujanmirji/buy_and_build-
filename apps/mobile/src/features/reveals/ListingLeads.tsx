import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import {
  askedByCode,
  askedLabel,
  ownListingName,
  ownListingPrice,
} from '@/features/estate/myListings';
import { LinkRows } from '@/features/estate/SellParts';
import { useMyListings } from '@/features/estate/useListings';
import { useReceivedRevealCounts } from '@/features/reveals/useReveals';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { API_BASE_URL } from '@/lib/config';
import { privateImage } from '@/lib/images';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useSessionToken } from '@/lib/useSessionToken';

/** Height over width of the home's photo, the white body's lip included. */
const RATIO = 345 / 412;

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

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/sell/listings'));

/** The home's photo, its price on the house tab, "2 people asked" and the status filter. */
export function ListingLeadsTop({
  listing,
  count,
  overlap,
  children,
}: {
  /** Undefined until the owner's list arrives, or when the address names none of theirs. */
  listing: Listing | undefined;
  count: number | null;
  /** How far the newest lead's card reaches up over this. */
  overlap: number;
  children: ReactNode;
}) {
  const c = useColors();
  const token = useSessionToken();
  const title = count === null ? 'Leads' : askedLabel(count);
  const about = listing ? `about ${ownListingName(listing)}` : 'about one of your listings';

  if (!listing) {
    return (
      <ScreenHeader
        leading="back"
        title={title}
        subtitle={about}
        tone="properties"
        overlap={overlap}
      >
        {children}
      </ScreenHeader>
    );
  }
  const photo = privateImage(listing.coverImageUrl, token, API_BASE_URL);
  return (
    <View>
      <PhotoTop
        photo={photo.source}
        photoHeaders={photo.headers}
        ratio={RATIO}
        status={ownListingPrice(listing)}
        noPhotoLabel="No photo yet"
        top={<RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />}
      />
      <View style={[styles.words, { paddingBottom: overlap + 16 }]}>
        <Text
          style={[textStyles.display, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          {title}
        </Text>
        <Text style={[textStyles.body, { color: c.ink }]}>{about}</Text>
        <View style={styles.filter}>{children}</View>
      </View>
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
  words: { paddingHorizontal: pageEdge, paddingTop: 4 },
  filter: { marginTop: 16 },
  foot: { paddingHorizontal: pageEdge, paddingTop: 16, gap: 12 },
});
