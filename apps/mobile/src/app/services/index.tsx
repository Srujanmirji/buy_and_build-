import { useState } from 'react';
import { Stack, router } from 'expo-router';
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
import { useProviders } from '@/features/trades/useProviders';

/**
 * The trade directory, for anybody — browsing needs no account.
 *
 * Like properties, the app could list a business and not show one. The
 * filter is the trade, because that is the first thing somebody looking for
 * help knows: they need a plumber, not "a service".
 */
export default function Services() {
  const [trade, setTrade] = useState<Trade | null>(null);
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
  } = useProviders(trade);
  const chips: readonly { id: Trade | null; label: string }[] = [
    { id: null, label: 'All' },
    ...TRADES.map((option) => ({ id: option.id, label: option.plural })),
  ];

  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={(provider) => provider.listingCode}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Stack.Screen options={{ headerShown: true, title: 'Services' }} />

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
        isPending ? (
          <ActivityIndicator style={styles.state} />
        ) : error ? (
          <View style={styles.state}>
            <Text style={styles.errorText}>{error.message}</Text>
            <Pressable onPress={() => void refetch()} style={styles.retry} accessibilityRole="button">
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.state}>
            <Text style={styles.emptyTitle}>
              {trade === null
                ? 'No businesses listed yet.'
                : `No ${TRADES.find((option) => option.id === trade)?.plural.toLowerCase()} listed yet.`}
            </Text>
            <Text style={styles.muted}>New businesses appear here as soon as they are listed.</Text>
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
  page: { padding: 20, paddingBottom: 40, gap: 12, backgroundColor: '#f8fafc', flexGrow: 1 },
  header: { gap: 12, marginBottom: 4 },
  chips: { gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  chipTextOn: { color: '#fff' },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  trade: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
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
  name: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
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
  footer: { gap: 8, alignItems: 'center', marginTop: 8 },
  loadMore: {
    minHeight: 44,
    minWidth: 160,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#0f172a',
    backgroundColor: '#fff',
  },
  loadMoreText: { color: '#0f172a', fontWeight: '800', fontSize: 13 },
});
