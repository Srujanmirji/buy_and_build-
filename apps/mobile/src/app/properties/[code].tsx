import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  listingFacts,
  listingPlace,
  listingPrice,
  propertyTypeLabel,
} from '@/features/estate/listingDisplay';
import { useListing } from '@/features/estate/useListings';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ApiError } from '@/lib/api';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { formatShortDate } from '@/lib/dates';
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

  const uri = imageUri(listing.coverImageUrl, ASSET_BASE_URL);
  const listedOn = formatShortDate(listing.publishedAt);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: listing.city }} />

      {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" /> : null}

      <Text style={styles.purpose}>{listing.purpose === 'rent' ? 'For rent' : 'For sale'}</Text>
      <Text style={styles.title}>{listing.title}</Text>
      <Text style={styles.place}>{listingPlace(listing)}</Text>

      <View style={styles.priceRow}>
        <Text style={styles.price}>{listingPrice(listing)}</Text>
        {listing.isVerified ? <Text style={styles.verified}>Verified</Text> : null}
      </View>
      <Text style={styles.muted}>{listingFacts(listing).join(' · ')}</Text>

      <View style={styles.card}>
        <Detail label="Type" value={propertyTypeLabel(listing.propertyType)} />
        {listing.bedrooms ? <Detail label="Bedrooms" value={String(listing.bedrooms)} /> : null}
        {listing.bathrooms ? <Detail label="Bathrooms" value={String(listing.bathrooms)} /> : null}
        {listing.builtUpAreaSqft ? (
          <Detail label="Built-up area" value={formatArea(listing.builtUpAreaSqft)} />
        ) : null}
        {listing.pincode ? <Detail label="Pincode" value={listing.pincode} /> : null}
        {listedOn ? <Detail label="Listed on" value={listedOn} /> : null}
        <Detail label="Listing" value={listing.listingCode} />
      </View>

      <ContactPanel subjectType="listing" subjectCode={listing.listingCode} who="the owner" />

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
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: '#f8fafc' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  image: { width: '100%', height: 220, borderRadius: 14, backgroundColor: '#f1f5f9', marginBottom: 10 },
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
