import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useBlockedPeople, useUnblock } from './useBlocks';

/**
 * Blocked people, in Account (App Review 1.2): what was blocked from, and the
 * way back. Named by what the user saw, never by a number.
 */
export function BlockedPeople() {
  const c = useColors();
  const { user } = useSession();
  const people = useBlockedPeople(user?.id ?? null);
  const unblock = useUnblock();

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
      <Text style={[textStyles.caption, styles.title, { color: c.muted }]} accessibilityRole="header">
        Blocked people
      </Text>

      {people.isPending ? <ActivityIndicator color={c.muted} accessibilityLabel="Loading blocked people" /> : null}
      {people.error ? (
        <>
          <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
            {people.error.message}
          </Text>
          <Pressable onPress={() => void people.refetch()} accessibilityRole="button" style={styles.quiet}>
            <Text style={[textStyles.subheadline, { color: c.ink }]}>Try again</Text>
          </Pressable>
        </>
      ) : null}
      {people.data?.items.length === 0 ? (
        <Text style={[textStyles.subheadline, { color: c.muted }]}>
          You haven’t blocked anyone. You can block a buyer from a lead or the requirements board, the
          person behind a listing from its page, or someone who responded to your requirement.
        </Text>
      ) : null}
      {people.data?.items.map((person) => (
        <View key={person.id} style={[styles.row, { borderTopColor: c.surfaceDim }]}>
          <View style={styles.words}>
            <Text style={[textStyles.headline, { color: c.ink }]}>{person.label}</Text>
            <Text style={[textStyles.footnote, { color: c.muted }]}>
              Blocked on {new Date(person.blockedAt).toLocaleDateString('en-IN')}
            </Text>
          </View>
          <Pressable
            onPress={() => unblock.mutate(person.id)}
            disabled={unblock.isPending}
            accessibilityRole="button"
            accessibilityLabel={`Unblock ${person.label}`}
            style={[styles.quiet, { borderColor: c.border }]}
          >
            <Text style={[textStyles.subheadline, { color: c.ink }]}>Unblock</Text>
          </Pressable>
        </View>
      ))}
      {unblock.error ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          {unblock.error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 12 },
  title: { textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, paddingTop: 10 },
  words: { flexShrink: 1, gap: 2 },
  quiet: {
    minHeight: minTouch,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
