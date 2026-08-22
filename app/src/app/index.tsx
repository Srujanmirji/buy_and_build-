import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { zSku } from '@buybuild/contracts/schemas';
import type { Sku } from '@buybuild/contracts/types';
import { apiRequest } from '@/lib/api';
import { API_BASE_URL } from '@/lib/config';

/**
 * The scaffold's proof of life.
 *
 * It reads the real catalogue through the real contract types, which is the
 * whole reason for building the app in TypeScript alongside the website: if an
 * endpoint changes shape, this stops compiling.
 *
 * Replaced by the materials list in task 3.1.
 */
function parseCatalogue(json: unknown): Sku[] {
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((row) => {
    const parsed = zSku.safeParse(row);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

/** Integer paise, as everywhere in this project. 38000 is ₹380. */
function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export default function Home() {
  const { data, error, isPending } = useQuery({
    queryKey: ['catalogue'],
    queryFn: () =>
      apiRequest('/v1/catalogue/skus', parseCatalogue, {
        anonymous: true,
        fallbackError: 'Could not load the catalogue.',
      }),
  });

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Buy &amp; Build</Text>
      <Text style={styles.subtitle}>Connected to {API_BASE_URL}</Text>

      {isPending && <ActivityIndicator style={styles.spinner} />}

      {error && (
        <View style={styles.error}>
          <Text style={styles.errorText}>{error.message}</Text>
          <Text style={styles.hint}>
            On a real device, localhost is the phone. Set EXPO_PUBLIC_API_BASE_URL to this
            machine&apos;s address on the network.
          </Text>
        </View>
      )}

      {data?.map((sku) => (
        <View key={sku.id} style={styles.row}>
          <Text style={styles.name}>{sku.name}</Text>
          <Text style={styles.price}>
            {formatPaise(sku.pricePaise)} <Text style={styles.unit}>/{sku.unit}</Text>
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 64, gap: 12 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 12, color: '#64748b', marginBottom: 8 },
  spinner: { marginTop: 24 },
  error: { backgroundColor: '#fff1f2', borderColor: '#fecdd3', borderWidth: 1, borderRadius: 12, padding: 14, gap: 6 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
  hint: { color: '#9f1239', fontSize: 11 },
  row: { backgroundColor: '#fff', borderColor: '#e2e8f0', borderWidth: 1, borderRadius: 12, padding: 14, gap: 4 },
  name: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  price: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  unit: { fontSize: 11, fontWeight: '500', color: '#64748b' },
});
