import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { searchFromWebUrl, searchParam } from './savedSearch';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius } from '@/lib/theme';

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
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 12,
  },
  cardTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  body: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  open: { flex: 1, minHeight: 44, justifyContent: 'center' },
  label: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  quiet: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.control,
  },
  quietText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  errorText: { flex: 1, color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
});
