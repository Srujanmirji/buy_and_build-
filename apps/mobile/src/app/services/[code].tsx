import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { providerFacts, providerPlace, tradeLabel } from '@/features/trades/providerDisplay';
import { useProvider } from '@/features/trades/useProviders';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ApiError } from '@/lib/api';

/**
 * One business's own page.
 *
 * No rating: no review can be written anywhere yet, so any rating in the data
 * would be one nobody gave. The number comes from the contact panel, only
 * when asked for.
 */
export default function ServiceDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data: provider, error, isPending } = useProvider(code ?? '');

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <ActivityIndicator />
      </View>
    );
  }

  if (error || !provider) {
    const isGone = error instanceof ApiError && error.status === 404;
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <Text style={styles.errorText}>
          {isGone || !error ? 'This business is no longer listed.' : error.message}
        </Text>
      </View>
    );
  }

  const facts = providerFacts(provider);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: tradeLabel(provider.category) }} />

      <View style={styles.topRow}>
        <Text style={styles.trade}>{tradeLabel(provider.category)}</Text>
        {provider.isVerified ? <Text style={styles.verified}>Verified</Text> : null}
      </View>
      <Text style={styles.name}>{provider.businessName}</Text>
      <Text style={styles.place}>{providerPlace(provider)}</Text>

      <View style={styles.card}>
        <Detail label="Trade" value={tradeLabel(provider.category)} />
        {provider.experienceYears > 0 ? (
          <Detail label="In business" value={facts[0] ?? ''} />
        ) : null}
        {provider.projectsCompleted > 0 ? (
          <Detail label="Projects" value={String(provider.projectsCompleted)} />
        ) : null}
        {provider.pincode ? <Detail label="Pincode" value={provider.pincode} /> : null}
        <Detail label="Listing" value={provider.listingCode} />
      </View>

      <ContactPanel subjectType="provider" subjectCode={provider.listingCode} who="this business" />

      {provider.about ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>About</Text>
          <Text style={styles.cardBody}>{provider.about}</Text>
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
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trade: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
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
  name: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  place: { fontSize: 13, color: '#475569' },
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
