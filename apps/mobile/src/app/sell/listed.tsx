import { Stack, router } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Listing, PublicProvider } from '@buybuild/contracts/types';
import { isListingPublic, listingPrice, listingStatusLabel } from '@/features/estate/listingDisplay';
import { useMyListings } from '@/features/estate/useListings';
import { providerPlace, tradeLabel } from '@/features/trades/providerDisplay';
import { useMyProviders } from '@/features/trades/useProviders';
import { useSession } from '@/lib/sessionContext';

/**
 * Everything this account has listed, and where each one stands.
 *
 * The app could post a property or a business and never show it again — and
 * when a listing was taken down, the reviewer's note explaining why had
 * nowhere to be read. Both are here now.
 *
 * Only a live listing opens its public page. Anything else would land on
 * "no longer listed", which is true of the public and misleading to the owner.
 */
export default function Listed() {
  const { user } = useSession();
  const listings = useMyListings(user?.id ?? null);
  const providers = useMyProviders(user?.id ?? null);
  const isRefreshing = listings.isRefetching || providers.isRefetching;

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            void listings.refetch();
            void providers.refetch();
          }}
        />
      }
    >
      <Stack.Screen options={{ headerShown: true, title: 'What you have listed' }} />

      <Section title="Properties">
        {listings.isPending ? <ActivityIndicator /> : null}
        {listings.error ? (
          <LoadError message={listings.error.message} onRetry={() => void listings.refetch()} />
        ) : null}
        {listings.data?.length === 0 ? (
          <Empty text="No properties yet." action="Post a property" to="/sell/property" />
        ) : null}
        {listings.data?.map((listing) => <ListingRow key={listing.listingCode} listing={listing} />)}
      </Section>

      <Section title="Businesses">
        {providers.isPending ? <ActivityIndicator /> : null}
        {providers.error ? (
          <LoadError message={providers.error.message} onRetry={() => void providers.refetch()} />
        ) : null}
        {providers.data?.length === 0 ? (
          <Empty text="No businesses yet." action="List a business" to="/sell/service" />
        ) : null}
        {providers.data?.map((provider) => <ProviderRow key={provider.listingCode} provider={provider} />)}
      </Section>
    </ScrollView>
  );
}

/** A server nobody reached is not an empty list, and pull-to-refresh is not obvious. */
function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.loadError}>
      <Text style={styles.errorText}>{message}</Text>
      <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button">
        <Text style={styles.retryText}>Try again</Text>
      </Pressable>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Empty({ text, action, to }: { text: string; action: string; to: '/sell/property' | '/sell/service' }) {
  return (
    <View style={styles.card}>
      <Text style={styles.body}>{text}</Text>
      <Pressable onPress={() => router.push(to)} style={styles.link} accessibilityRole="button">
        <Text style={styles.linkText}>{action}</Text>
      </Pressable>
    </View>
  );
}

function ListingRow({ listing }: { listing: Listing }) {
  const isPublic = isListingPublic(listing.status);
  const status = listingStatusLabel(listing.status);

  const body = (
    <>
      <View style={styles.topRow}>
        <Text style={styles.name} numberOfLines={2}>
          {listing.title}
        </Text>
        <Text style={[styles.status, isPublic ? styles.statusLive : styles.statusOther]}>{status}</Text>
      </View>
      <Text style={styles.meta}>
        {listingPrice(listing)} · {listing.listingCode}
      </Text>
      {listing.reviewerFeedback ? (
        <View style={styles.note}>
          <Text style={styles.noteTitle}>Reviewer&apos;s note</Text>
          <Text style={styles.noteBody}>{listing.reviewerFeedback}</Text>
        </View>
      ) : null}
    </>
  );

  if (!isPublic) return <View style={styles.card}>{body}</View>;

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      accessibilityRole="button"
      accessibilityLabel={`${listing.title}, ${status}. Opens the public page.`}
    >
      {body}
    </Pressable>
  );
}

function ProviderRow({ provider }: { provider: PublicProvider }) {
  // A business with a publish date is in the directory; one without is not.
  const isLive = provider.publishedAt != null;
  const status = isLive ? 'Live' : 'Not live yet';

  const body = (
    <>
      <View style={styles.topRow}>
        <Text style={styles.name} numberOfLines={2}>
          {provider.businessName}
        </Text>
        <Text style={[styles.status, isLive ? styles.statusLive : styles.statusOther]}>{status}</Text>
      </View>
      <Text style={styles.meta}>
        {tradeLabel(provider.category)} · {providerPlace(provider)}
      </Text>
    </>
  );

  if (!isLive) return <View style={styles.card}>{body}</View>;

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/services/${provider.listingCode}`)}
      accessibilityRole="button"
      accessibilityLabel={`${provider.businessName}, ${status}. Opens the public page.`}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 22, backgroundColor: '#f8fafc' },
  section: { gap: 10 },
  sectionTitle: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  name: { fontSize: 15, fontWeight: '700', color: '#0f172a', flexShrink: 1 },
  status: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  statusLive: { color: '#065f46', backgroundColor: '#d1fae5' },
  statusOther: { color: '#92400e', backgroundColor: '#fef3c7' },
  meta: { fontSize: 12, color: '#64748b' },
  note: { backgroundColor: '#fff7ed', borderRadius: 8, padding: 10, gap: 2, marginTop: 4 },
  noteTitle: { fontSize: 11, fontWeight: '800', color: '#9a3412', textTransform: 'uppercase' },
  noteBody: { fontSize: 13, color: '#7c2d12', lineHeight: 18 },
  body: { fontSize: 13, color: '#334155' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 13, fontWeight: '800', color: '#0f172a', textDecorationLine: 'underline' },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
  loadError: { gap: 10, alignItems: 'flex-start' },
  retry: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  retryText: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
