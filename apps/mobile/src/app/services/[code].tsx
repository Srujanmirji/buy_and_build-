import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { providerFacts, providerPlace, tradeLabel } from '@/features/trades/providerDisplay';
import { useProvider } from '@/features/trades/useProviders';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { colors, fonts, radius } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';

const PAGE_END = 40;

/**
 * One business's own page.
 *
 * No rating: no review can be written anywhere yet, so any rating in the data
 * would be one nobody gave. The number comes from the contact panel, only
 * when asked for.
 */
export default function ServiceDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const bottomInset = useBottomInset();
  const { data: provider, error, isPending, refetch } = useProvider(code ?? '');

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  if (error || !provider) {
    const isGone = !error || (error instanceof ApiError && error.status === 404);
    return (
      <ScrollView contentContainerStyle={styles.failed}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        {isGone ? (
          <ScreenState kind="empty" title="No longer listed" message="This business is no longer listed." />
        ) : (
          <ScreenState
            kind="error"
            title="Couldn’t load this business"
            message={error.message}
            action={{ label: 'Try again', onPress: () => void refetch() }}
          />
        )}
      </ScrollView>
    );
  }

  const facts = providerFacts(provider);

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}>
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

      <ReportOrBlock subject={{ kind: 'provider', code: provider.listingCode }} />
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
  page: { padding: 20, gap: 6, backgroundColor: colors.page },
  failed: { flexGrow: 1 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
  name: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink },
  place: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
    marginTop: 14,
  },
  cardTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  cardBody: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, lineHeight: 19 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  detailValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, flexShrink: 1, textAlign: 'right' },
});
