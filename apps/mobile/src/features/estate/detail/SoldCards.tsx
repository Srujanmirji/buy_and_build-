import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { cardTitle } from '../listingCard';
import { priceParts } from '../listingDisplay';
import { ListingRowCard } from '../ListingRowCard';
import { NoteCard } from '../NoteCard';
import { SaveSearchButton } from '../SaveSearchButton';
import { useSimilarListings } from '../useListings';
import { useShortlist } from '../useShortlist';
import { contactPoster, pageKind, similarFilters } from './detailModel';

/** A home that is sold or let (board HomeSold): what it was, then the way on. */

const OTHERS_SHOWN = 3;

/** In place of the price: the news, and whether it is among their saved homes. */
export function SoldIntro({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const { isSignedIn, isSaved, toggle } = useShortlist();
  const isRent = listing.purpose === 'rent';
  const { amount, per } = priceParts(listing);
  const price =
    listing.salePricePaise == null && listing.monthlyRentPaise == null
      ? ''
      : `, last asked at ${amount}${per ? ' a month' : ''}`;
  const what = { pg: 'PG', land: 'plot', commercial: 'place', rent: 'home', sale: 'home' }[
    pageKind(listing)
  ];
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
        {`This ${what} has been ${isRent ? 'rented' : 'sold'}`}
      </Text>
      <Text style={[textStyles.body, styles.under, { color: c.muted }]}>
        {`${cardTitle(listing)}${price}. The ${contactPoster(listing)} marked it no longer available.`}
      </Text>
      {isSignedIn && isSaved(listing.listingCode) ? (
        <View style={[styles.saved, { borderColor: c.line }]}>
          <Icon name="heart" size={20} color={c.ink} />
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>
            It is in your saved homes
          </Text>
          <TextLink
            label="Remove"
            accessibilityLabel="Remove it from your saved homes"
            onPress={() => toggle(listing)}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Homes like it that are still on the market, and an alert for the next one. */
export function SoldNext({
  listing,
  now,
  onSeeAll,
}: {
  listing: PublicListing;
  now: Date;
  onSeeAll: () => void;
}) {
  const similar = useSimilarListings(listing.listingCode);
  const [note, setNote] = useState('');
  useAnnounce(note);
  const others =
    similar.data?.items.filter((item) => item.isAvailable).slice(0, OTHERS_SHOWN) ?? [];
  const deal = listing.purpose === 'rent' ? 'rent' : 'sale';
  const kind = {
    pg: 'PGs',
    land: 'plots',
    commercial: 'offices and shops',
    rent: 'homes',
    sale: 'homes',
  }[pageKind(listing)];
  return (
    <>
      {others.length > 0 ? (
        <View style={styles.others}>
          <SectionTitle
            title={`Still for ${deal}, like this one`}
            action={{ onPress: onSeeAll, accessibilityLabel: 'See all similar ones' }}
          />
          {others.map((item) => (
            <ListingRowCard key={item.listingCode} listing={item} now={now} />
          ))}
        </View>
      ) : null}
      <View style={styles.alert}>
        <NoteCard
          icon="bell"
          title="Do not miss the next one"
          message={
            note ||
            `Save a search for ${kind} for ${deal} in ${listing.city} and we will tell you when one is posted.`
          }
          action={
            <SaveSearchButton
              purpose={listing.purpose}
              filters={similarFilters(listing)}
              onNote={setNote}
              isLarge
              isDark
            />
          }
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  under: { marginTop: 4 },
  words: { flex: 1 },
  saved: {
    marginTop: 14,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
  },
  others: { marginTop: 20, gap: 10 },
  alert: { marginTop: 12 },
});
