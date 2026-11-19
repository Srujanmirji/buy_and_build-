import { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { ListingPurpose } from '@/features/estate/estate.client';
import { FilterSheet } from '@/features/estate/FilterSheet';
import { SaveSearchButton } from '@/features/estate/SaveSearchButton';
import { searchFromParam } from '@/features/estate/savedSearch';
import {
  EMPTY_FILTERS,
  activeFilterCount,
  type SearchFilters,
} from '@/features/estate/searchFilters';
import { PropertyListCard } from '@/features/estate/PropertyListCard';
import { Icon } from '@/features/ui/Icon';
import { useListings } from '@/features/estate/useListings';
import { colors, fonts, radius } from '@/lib/theme';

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
                <Icon name="filter" size={18} color={filterCount > 0 ? colors.white : colors.ink} />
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
      renderItem={({ item }) => <PropertyListCard listing={item} />}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 12, backgroundColor: colors.page, flexGrow: 1 },
  header: { gap: 12, marginBottom: 4 },
  // The website's search tabs: words on a rule, the chosen one in action orange.
  segment: {
    flexDirection: 'row',
    gap: 24,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  segmentButton: {
    minHeight: 44,
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  segmentButtonOn: { borderBottomColor: colors.actionText },
  segmentText: { fontSize: 16, fontFamily: fonts.semibold, color: colors.ink },
  segmentTextOn: { color: colors.actionText },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  toolbarButtons: { flexDirection: 'row', gap: 8 },
  note: { fontSize: 12, fontFamily: fonts.regular, color: colors.body },
  filterButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surface,
  },
  filterButtonOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  filterTextOn: { color: colors.white },
  state: { alignItems: 'center', gap: 10, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center' },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center' },
  retry: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.action,
  },
  retryText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 13 },
});
