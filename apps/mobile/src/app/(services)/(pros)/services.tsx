import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { PincodeBox } from '@/features/location/PincodeBox';
import { useLocation } from '@/features/location/locationStore';
import { SectionSwitch } from '@/features/navigation/SectionSwitch';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { TRADES, providerFacts, providerPlace, tradeLabel } from '@/features/trades/providerDisplay';
import type { Trade } from '@/features/trades/trades.client';
import { useProviders, useSearchArea } from '@/features/trades/useProviders';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * The trade directory, for anybody — browsing needs no account.
 *
 * Like properties, the app could list a business and not show one. The
 * filter is the trade, because that is the first thing somebody looking for
 * help knows: they need a plumber, not "a service". With a pincode it starts
 * with their own district, and all of India is one tap away.
 */
export default function Services() {
  const [trade, setTrade] = useState<Trade | null>(null);
  const { pincode } = useLocation();
  // The pincode it was asked for, so a new pincode shows its own district again.
  const { all } = useLocalSearchParams<{ all?: string }>();
  const isAll = pincode !== null && all === pincode;
  const area = useSearchArea(pincode, isAll);
  const {
    data,
    error,
    isPending,
    refetch,
    isRefetching,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useProviders({ trade, city: area.city }, area.isReady);
  // While the district is unknown, that is what to ask for again: the list follows it.
  const refresh = () => void (area.canRetry && !isAll ? area.retry() : refetch());
  const showAll = () => router.setParams({ all: pincode ?? '' });
  const chips: readonly { id: Trade | null; label: string }[] = [
    { id: null, label: 'All' },
    ...TRADES.map((option) => ({ id: option.id, label: option.plural })),
  ];

  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={(provider) => provider.listingCode}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Stack.Screen options={{ headerShown: true, title: 'Services' }} />
          <SectionSwitch current="services" />

          <PincodeBox
            // Remounted when the pincode changes elsewhere, so the box never shows an old one.
            key={pincode ?? ''}
            label="Your pincode"
            inputLabel="Your pincode"
            note={
              pincode === null
                ? 'Enter your pincode to see businesses in your district.'
                : area.hasFailed
                  ? 'We could not look up that pincode, so businesses from all areas are listed.'
                  : area.district === null
                    ? 'Finding your district…'
                    : isAll
                      ? 'Businesses from all areas.'
                      : `Businesses in ${area.district}.`
            }
          />
          {pincode !== null && area.district !== null ? (
            <Pressable
              onPress={isAll ? () => router.setParams({ all: '' }) : showAll}
              style={styles.areaSwitch}
              accessibilityRole="button"
            >
              <Text style={styles.areaSwitchText}>
                {isAll ? `Show only ${area.district}` : 'Show all areas'}
              </Text>
            </Pressable>
          ) : area.canRetry ? (
            <Pressable
              onPress={() => void area.retry()}
              style={styles.areaSwitch}
              accessibilityRole="button"
              accessibilityLabel="Try looking up your pincode again"
            >
              <Text style={styles.areaSwitchText}>Try again</Text>
            </Pressable>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            accessibilityRole="tablist"
          >
            {chips.map((chip) => {
              const isSelected = chip.id === trade;
              return (
                <Pressable
                  key={chip.label}
                  onPress={() => setTrade(chip.id)}
                  style={[styles.chip, isSelected && styles.chipOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextOn]}>{chip.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {data && data.total > 0 ? (
            <Text style={styles.muted}>
              {data.items.length < data.total
                ? `Showing ${data.items.length} of ${data.total} businesses`
                : `${data.total} ${data.total === 1 ? 'business' : 'businesses'}`}
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        isPending || !area.isReady ? (
          <ActivityIndicator style={styles.state} />
        ) : error ? (
          <View style={styles.state}>
            <Text style={styles.errorText}>{error.message}</Text>
            <Pressable onPress={refresh} style={styles.retry} accessibilityRole="button">
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.state}>
            <Text style={styles.emptyTitle}>
              {`No ${trade === null ? 'businesses' : TRADES.find((option) => option.id === trade)?.plural.toLowerCase()} listed ${area.city === null ? 'yet' : `in ${area.city} yet`}.`}
            </Text>
            <Text style={styles.muted}>New businesses appear here as soon as they are listed.</Text>
            {area.city !== null ? (
              <Pressable onPress={showAll} style={styles.retry} accessibilityRole="button">
                <Text style={styles.retryText}>Show all areas</Text>
              </Pressable>
            ) : null}
          </View>
        )
      }
      renderItem={({ item }) => <ProviderCard provider={item} />}
      ListFooterComponent={
        // A button, not load-on-scroll: the count above says how many are
        // left, and the person decides whether to see them.
        hasNextPage ? (
          <View style={styles.footer}>
            {isFetchNextPageError ? (
              <Text style={styles.errorText}>Could not load more. Try again.</Text>
            ) : null}
            <Pressable
              onPress={() => void fetchNextPage()}
              disabled={isFetchingNextPage}
              style={styles.loadMore}
              accessibilityRole="button"
              accessibilityState={{ busy: isFetchingNextPage }}
            >
              {isFetchingNextPage ? (
                <ActivityIndicator />
              ) : (
                <Text style={styles.loadMoreText}>Load more</Text>
              )}
            </Pressable>
          </View>
        ) : null
      }
    />
  );
}

function ProviderCard({ provider }: { provider: PublicProvider }) {
  const place = providerPlace(provider);
  const facts = providerFacts(provider);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/services/${provider.listingCode}`)}
      accessibilityRole="button"
      accessibilityLabel={`${provider.businessName}, ${tradeLabel(provider.category)}, ${place}`}
    >
      <View style={styles.topRow}>
        <Text style={styles.trade}>{tradeLabel(provider.category)}</Text>
        {provider.isVerified ? <Text style={styles.verified}>Verified</Text> : null}
      </View>
      <Text style={styles.name} numberOfLines={2}>
        {provider.businessName}
      </Text>
      <Text style={styles.place}>{place}</Text>
      {facts.length > 0 ? <Text style={styles.facts}>{facts.join(' · ')}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 12, backgroundColor: colors.page, flexGrow: 1 },
  header: { gap: 12, marginBottom: 4 },
  areaSwitch: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  areaSwitchText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, textDecorationLine: 'underline' },
  chips: { gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 13, fontFamily: fonts.bold, color: colors.body },
  chipTextOn: { color: colors.white },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 4,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  trade: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  verified: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.success,
    backgroundColor: colors.successPale,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  name: { fontSize: 17, fontFamily: fonts.bold, color: colors.ink },
  place: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  facts: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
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
  footer: { gap: 8, alignItems: 'center', marginTop: 8 },
  loadMore: {
    minHeight: 44,
    minWidth: 160,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  loadMoreText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
});
