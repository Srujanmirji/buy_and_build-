import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  furnishedItems,
  listingPlace,
  mapsUrl,
  priceParts,
  propertyTypeLabel,
  sellerBadge,
} from '@/features/estate/listingDisplay';
import { ListingMap } from '@/features/estate/ListingMap';
import { ListingVideo } from '@/features/estate/ListingVideo';
import { PhotoStrip } from '@/features/estate/PhotoStrip';
import { SellerBadge } from '@/features/estate/SellerBadge';
import { SpecGrid } from '@/features/estate/SpecGrid';
import { Icon } from '@/features/ui/Icon';
import { useListing, useMyListings } from '@/features/estate/useListings';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ApiError } from '@/lib/api';
import { API_BASE_URL } from '@/lib/config';
import { formatMemberSince, formatShortDate } from '@/lib/dates';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * One property's own page.
 *
 * The owner's number is not on this endpoint and never will be. It comes from
 * the contact panel, only when asked for — see ContactPanel.
 */
export default function PropertyDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data: listing, error, isPending } = useListing(code ?? '');
  const { user } = useSession();
  // The public listing never says who posted it, so ask the viewer's own
  // listings. A failed check leaves contact offered, as it always was.
  const { data: mine } = useMyListings(user?.id ?? null);
  const isOwn = mine?.some((own) => own.listingCode === code) ?? false;

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <ActivityIndicator />
      </View>
    );
  }

  // A listing that was taken down and a server nobody reached are different
  // answers, and "no longer listed" is a lie when nobody managed to look.
  if (error || !listing) {
    const isGone = error instanceof ApiError && error.status === 404;
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <Text style={styles.errorText}>
          {isGone || !error ? 'This property is no longer listed.' : error.message}
        </Text>
      </View>
    );
  }

  const listedOn = formatShortDate(listing.publishedAt);
  const photos =
    listing.photos ?? (listing.coverImageUrl ? [{ id: 'cover', url: listing.coverImageUrl, isCover: true }] : []);
  const mapLink = mapsUrl(listing);
  const videoLink = listing.video ? imageUri(listing.video.url, API_BASE_URL) : null;
  const { amount, per } = priceParts(listing);
  const items = furnishedItems(listing);
  const badge = sellerBadge(listing);
  const memberSince = formatMemberSince(listing.sellerSince);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: listing.city }} />

      <PhotoStrip title={listing.title} photos={photos} />

      {!listing.isAvailable ? (
        <Text style={styles.gone}>
          {listing.purpose === 'rent' ? 'Already rented out' : 'Already sold'} — the poster marked it unavailable.
        </Text>
      ) : null}

      <Text style={styles.purpose}>
        {propertyTypeLabel(listing.propertyType)} for {listing.purpose === 'rent' ? 'rent' : 'sale'}
      </Text>
      <Text style={styles.title} accessibilityRole="header">
        {listing.title}
      </Text>
      <View style={styles.placeRow}>
        <Icon name="pin" size={16} color={colors.actionText} />
        <Text style={styles.place}>{listingPlace(listing)}</Text>
      </View>

      <Text style={styles.price}>
        {amount}
        {per ? <Text style={styles.per}> {per}</Text> : null}
      </Text>
      <View style={styles.badges}>
        <SellerBadge listing={listing} />
        {/* The property's paperwork, not the seller: a separate check. */}
        {listing.isVerified ? (
          <View style={styles.verified}>
            <Icon name="shield" size={14} color={colors.success} />
            <Text style={styles.verifiedText}>Verified listing</Text>
          </View>
        ) : null}
      </View>

      {videoLink ? <ListingVideo uri={videoLink} title={listing.title} /> : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Property details</Text>
        <SpecGrid listing={listing} />
        {listing.pincode ? <Detail label="Pincode" value={listing.pincode} /> : null}
        {listedOn ? <Detail label="Listed on" value={listedOn} /> : null}
        <Detail label="Listing" value={listing.listingCode} />
      </View>

      {mapLink && listing.latitude != null && listing.longitude != null ? (
        <ListingMap
          latitude={listing.latitude}
          longitude={listing.longitude}
          title={listing.title}
          mapsUrl={mapLink}
        />
      ) : null}

      {listing.furnishing !== 'unfurnished' && items.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>What comes with it</Text>
          <Text style={styles.cardBody}>{items.join(' · ')}</Text>
        </View>
      ) : null}

      {listing.sellerName || badge ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Posted by</Text>
          {listing.sellerName ? <Text style={styles.sellerName}>{listing.sellerName}</Text> : null}
          {badge ? <SellerBadge listing={listing} /> : null}
          {memberSince ? <Text style={styles.muted}>{memberSince}</Text> : null}
          <Text style={styles.muted}>Phone number shared only after you reveal contact.</Text>
        </View>
      ) : null}

      {isOwn ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your listing</Text>
          <Text style={styles.cardBody}>
            This is how buyers see it. They reveal your number from here; you can’t reveal your own.
          </Text>
        </View>
      ) : (
        <ContactPanel subjectType="listing" subjectCode={listing.listingCode} who="the owner" />
      )}

      {listing.description ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>About this property</Text>
          <Text style={styles.cardBody}>{listing.description}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: colors.page },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  gone: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: colors.actionText,
    backgroundColor: colors.actionPale,
    padding: 10,
    borderRadius: radius.control,
    overflow: 'hidden',
    marginBottom: 6,
  },
  sellerName: { fontSize: 16, fontFamily: fonts.bold, color: colors.ink },
  purpose: { fontSize: 12, fontFamily: fonts.semibold, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  title: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink, lineHeight: 30, letterSpacing: -0.3 },
  place: { fontSize: 14, fontFamily: fonts.regular, color: colors.muted },
  price: { fontSize: 32, fontFamily: fonts.heading, color: colors.ink, letterSpacing: -0.6, marginTop: 12 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: 12, fontFamily: fonts.bold, color: colors.success },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  per: { fontSize: 14, fontFamily: fonts.medium, color: colors.muted, letterSpacing: 0 },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
    marginTop: 14,
  },
  cardTitle: { fontSize: 16, fontFamily: fonts.headingBold, color: colors.ink },
  cardBody: { fontSize: 14, fontFamily: fonts.regular, color: colors.body, lineHeight: 21 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  detailValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center' },
});
