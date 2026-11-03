import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  furnishedItems,
  furnishingLabel,
  listingFacts,
  listingPlace,
  listingPrice,
  mapsUrl,
  propertyTypeLabel,
  sellerBadge,
} from '@/features/estate/listingDisplay';
import { PhotoStrip } from '@/features/estate/PhotoStrip';
import { useListing, useMyListings } from '@/features/estate/useListings';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ApiError } from '@/lib/api';
import { API_BASE_URL } from '@/lib/config';
import { formatMemberSince, formatShortDate } from '@/lib/dates';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { formatArea } from '@buybuild/utils/formatters';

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
  const furnishing = furnishingLabel(listing);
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

      <Text style={styles.purpose}>{listing.purpose === 'rent' ? 'For rent' : 'For sale'}</Text>
      <Text style={styles.title}>{listing.title}</Text>
      <Text style={styles.place}>{listingPlace(listing)}</Text>

      <View style={styles.priceRow}>
        <Text style={styles.price}>{listingPrice(listing)}</Text>
        {listing.isVerified ? <Text style={styles.verified}>Verified</Text> : null}
      </View>
      <Text style={styles.muted}>{listingFacts(listing).join(' · ')}</Text>

      {mapLink || videoLink ? (
        <View style={styles.actions}>
          {videoLink ? <LinkButton label="Watch the video" url={videoLink} /> : null}
          {mapLink ? <LinkButton label="See on map" url={mapLink} /> : null}
        </View>
      ) : null}

      <View style={styles.card}>
        <Detail label="Type" value={propertyTypeLabel(listing.propertyType)} />
        {listing.bedrooms ? <Detail label="Bedrooms" value={String(listing.bedrooms)} /> : null}
        {listing.bathrooms ? <Detail label="Bathrooms" value={String(listing.bathrooms)} /> : null}
        {listing.builtUpAreaSqft ? (
          <Detail label="Built-up area" value={formatArea(listing.builtUpAreaSqft)} />
        ) : null}
        {furnishing ? <Detail label="Furnishing" value={furnishing} /> : null}
        {listing.pincode ? <Detail label="Pincode" value={listing.pincode} /> : null}
        {listedOn ? <Detail label="Listed on" value={listedOn} /> : null}
        <Detail label="Listing" value={listing.listingCode} />
      </View>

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
          {badge ? (
            <Text style={[styles.badge, badge.isVerified && styles.badgeVerified]}>{badge.label}</Text>
          ) : null}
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

function LinkButton({ label, url }: { label: string; url: string }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
      onPress={() => void Linking.openURL(url)}
      accessibilityRole="link"
    >
      <Text style={styles.linkButtonText}>{label}</Text>
    </Pressable>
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
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: '#f8fafc' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  gone: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9a3412',
    backgroundColor: '#ffedd5',
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 6,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  linkButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
  },
  pressed: { opacity: 0.7 },
  linkButtonText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  sellerName: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  badge: { fontSize: 12, fontWeight: '700', color: '#475569' },
  badgeVerified: { color: '#065f46' },
  purpose: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  place: { fontSize: 13, color: '#475569' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  price: { fontSize: 26, fontWeight: '800', color: '#0f172a' },
  verified: {
    fontSize: 11,
    fontWeight: '800',
    color: '#065f46',
    backgroundColor: '#d1fae5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  muted: { fontSize: 12, color: '#64748b' },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
    marginTop: 14,
  },
  cardTitle: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  cardBody: { fontSize: 13, color: '#334155', lineHeight: 19 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13, color: '#64748b' },
  detailValue: { fontSize: 13, fontWeight: '700', color: '#0f172a', flexShrink: 1, textAlign: 'right' },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13, textAlign: 'center' },
});
