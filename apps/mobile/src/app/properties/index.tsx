import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import type { ListingPurpose } from '@/features/estate/estate.client';
import { FilterSheet } from '@/features/estate/FilterSheet';
import { SaveSearchButton } from '@/features/estate/SaveSearchButton';
import { searchFromParam } from '@/features/estate/savedSearch';
import {
  EMPTY_FILTERS,
  activeFilterCount,
  type SearchFilters,
} from '@/features/estate/searchFilters';
import { listingFacts, listingPlace, listingPrice } from '@/features/estate/listingDisplay';
import { useListings } from '@/features/estate/useListings';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';

const PURPOSES: readonly { id: ListingPurpose; label: string; empty: string }[] = [
  { id: 'sale', label: 'Buy', empty: 'Nothing for sale here yet.' },
  { id: 'rent', label: 'Rent', empty: 'Nothing for rent here yet.' },
];

/**
 * Published properties, for anybody — browsing needs no account.
 *
 * Until this screen the app could post a property and not show one: a seller
 * listed a villa from their phone and no buyer on a phone could ever see it.
 *
 * Buy and Rent are separate lists rather than one mixed one, because the two
 * prices are not comparable — ₹6 Cr beside ₹25,000/month sorts as nonsense.
 */
export default function Properties() {
  // A saved search opens here as its website URL. A link can land on this
  // screen while it is already open, so a new one is read whenever it changes,
  // during render rather than in an effect that would first show the old list.
  const { search } = useLocalSearchParams<{ search?: string }>();
  const opened = searchFromParam(search);
  const [openedFrom, setOpenedFrom] = useState(search);
  const [purpose, setPurpose] = useState<ListingPurpose>(opened?.purpose ?? 'sale');
  const [filters, setFilters] = useState<SearchFilters>(opened?.filters ?? EMPTY_FILTERS);
  const [isFiltering, setIsFiltering] = useState(false);
  const [saveNote, setSaveNote] = useState('');
  if (search !== openedFrom) {
    setOpenedFrom(search);
    if (opened) {
      setPurpose(opened.purpose);
      setFilters(opened.filters);
      setSaveNote('');
    }
  }
  const { data, error, isPending, refetch, isRefetching } = useListings(purpose, filters);
  const filterCount = activeFilterCount(filters);
  const emptyText = PURPOSES.find((option) => option.id === purpose)?.empty;

  // A sale budget means nothing for rent, so switching drops it.
  const choosePurpose = (next: ListingPurpose) => {
    setPurpose(next);
    setFilters((current) => ({ ...current, budget: '' }));
    setSaveNote('');
  };

  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={(listing) => listing.listingCode}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Stack.Screen options={{ headerShown: true, title: 'Properties' }} />

          <View style={styles.segment} accessibilityRole="tablist">
            {PURPOSES.map((option) => {
              const isSelected = option.id === purpose;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => choosePurpose(option.id)}
                  style={[styles.segmentButton, isSelected && styles.segmentButtonOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text style={[styles.segmentText, isSelected && styles.segmentTextOn]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.toolbar}>
            <Text style={styles.muted}>
              {data && data.total > 0
                ? `${data.total} ${data.total === 1 ? 'property' : 'properties'}`
                : ''}
            </Text>
            <View style={styles.toolbarButtons}>
              <SaveSearchButton purpose={purpose} filters={filters} onNote={setSaveNote} />
              <Pressable
                onPress={() => setIsFiltering(true)}
                style={[styles.filterButton, filterCount > 0 && styles.filterButtonOn]}
                accessibilityRole="button"
                accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} on` : 'Filters'}
              >
                <Text style={[styles.filterText, filterCount > 0 && styles.filterTextOn]}>
                  {filterCount > 0 ? `Filters (${filterCount})` : 'Filters'}
                </Text>
              </Pressable>
            </View>
          </View>
          {saveNote ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {saveNote}
            </Text>
          ) : null}

          {isFiltering ? (
            <FilterSheet
              purpose={purpose}
              filters={filters}
              onClose={() => setIsFiltering(false)}
              onApply={(next) => {
                setFilters(next);
                setSaveNote('');
                setIsFiltering(false);
              }}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        isPending ? (
          <ActivityIndicator style={styles.state} />
        ) : error ? (
          // A server nobody reached is not the same answer as an empty list.
          <View style={styles.state}>
            <Text style={styles.errorText}>{error.message}</Text>
            <Pressable
              onPress={() => void refetch()}
              style={styles.retry}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : filterCount > 0 ? (
          <View style={styles.state}>
            <Text style={styles.emptyTitle}>No properties match these filters.</Text>
            <Pressable
              onPress={() => setFilters(EMPTY_FILTERS)}
              style={styles.retry}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Clear filters</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.state}>
            <Text style={styles.emptyTitle}>{emptyText}</Text>
            <Text style={styles.muted}>New listings appear here as soon as they are posted.</Text>
          </View>
        )
      }
      renderItem={({ item }) => <ListingCard listing={item} />}
    />
  );
}

function ListingCard({ listing }: { listing: PublicListing }) {
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const price = listingPrice(listing);
  const place = listingPlace(listing);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      accessibilityRole="button"
      // Read as one sentence, not as five unrelated fragments.
      accessibilityLabel={`${listing.title}, ${price}, ${place}`}
    >
      {/* Listing photos are served by the API, not the website. No photo means
          no photo box: a grey rectangle reads as a broken image. */}
      {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" /> : null}

      <View style={styles.cardBody}>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{price}</Text>
          {listing.isVerified ? <Text style={styles.verified}>Verified</Text> : null}
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {listing.title}
        </Text>
        <Text style={styles.place}>{place}</Text>
        <Text style={styles.facts}>{listingFacts(listing).join(' · ')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 12, backgroundColor: '#f8fafc', flexGrow: 1 },
  header: { gap: 12, marginBottom: 4 },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 4,
  },
  segmentButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonOn: { backgroundColor: '#fff' },
  segmentText: { fontSize: 14, fontWeight: '700', color: '#64748b' },
  segmentTextOn: { color: '#0f172a' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  toolbarButtons: { flexDirection: 'row', gap: 8 },
  note: { fontSize: 12, color: '#334155' },
  filterButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
  },
  filterButtonOn: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  filterText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  filterTextOn: { color: '#fff' },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  image: { width: '100%', height: 180, backgroundColor: '#f1f5f9' },
  cardBody: { padding: 14, gap: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  price: { fontSize: 22, fontWeight: '800', color: '#0f172a' },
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
  title: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  place: { fontSize: 13, color: '#475569' },
  facts: { fontSize: 12, color: '#64748b' },
  state: { alignItems: 'center', gap: 10, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  muted: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13, textAlign: 'center' },
  retry: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  retryText: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
