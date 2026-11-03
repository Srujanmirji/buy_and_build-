import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { searchFromWebUrl, searchParam } from './savedSearch';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';
import { useSession } from '@/lib/sessionContext';

/**
 * The account's saved searches: open one on Properties, or remove it. The same
 * list as the website's, since it lives on the account.
 */
export function SavedSearchList() {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { remove } = useSavedSearchActions(userId);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Saved searches</Text>

      {saved.isPending ? <ActivityIndicator /> : null}
      {saved.error ? (
        <View style={styles.row}>
          <Text style={styles.errorText}>{saved.error.message}</Text>
          <Pressable
            onPress={() => void saved.refetch()}
            style={styles.quiet}
            accessibilityRole="button"
          >
            <Text style={styles.quietText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {remove.error ? <Text style={styles.errorText}>{remove.error.message}</Text> : null}

      {saved.data?.length === 0 ? (
        <Text style={styles.body}>
          None yet. Save a search on Properties and we will tell you when new homes match, at most
          once a day.
        </Text>
      ) : null}

      {saved.data?.map((search) => {
        // A website URL this app cannot read still opens the plain list.
        const canOpen = searchFromWebUrl(search.url) !== null;
        return (
          <View key={search.id} style={styles.row}>
            <Pressable
              style={styles.open}
              onPress={() =>
                router.push(
                  canOpen
                    ? { pathname: '/properties', params: { search: searchParam(search.url) } }
                    : '/properties',
                )
              }
              accessibilityRole="link"
              accessibilityHint="Opens this search on Properties"
            >
              <Text style={styles.label}>{search.label}</Text>
            </Pressable>
            <Pressable
              style={styles.quiet}
              onPress={() => remove.mutate(search.id)}
              disabled={remove.isPending}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${search.label}`}
            >
              <Text style={styles.quietText}>Remove</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  cardTitle: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  body: { fontSize: 13, color: '#334155', lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  open: { flex: 1, minHeight: 44, justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  quiet: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  quietText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  errorText: { flex: 1, color: '#9f1239', fontWeight: '700', fontSize: 13 },
});
