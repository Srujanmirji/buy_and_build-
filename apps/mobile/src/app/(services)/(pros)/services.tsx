import { useState } from 'react';
import { Stack, router } from 'expo-router';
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
import { useProviders } from '@/features/trades/useProviders';
import { colors, fonts, radius } from '@/lib/theme';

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
          <SectionSwitch current="services" />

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
  page: { padding: 20, paddingBottom: 40, gap: 12, backgroundColor: colors.page, flexGrow: 1 },
  header: { gap: 12, marginBottom: 4 },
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
