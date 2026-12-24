import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { UndoBar } from '@/features/ui/UndoBar';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useBlockedList, useBlockedPeople } from './useBlocks';

/**
 * Blocked people, a row in Account's settings (App Review 1.2): what was
 * blocked from, and the way back. Named by what the user saw, never by a number.
 */
export function BlockedPeople() {
  const { user } = useSession();
  const people = useBlockedPeople(user?.id ?? null);
  const [isOpen, setIsOpen] = useState(false);
  // Nothing until the answer is in: "None" while loading could be false.
  const count = people.data?.items.length;

  return (
    <>
      <DisclosureRow
        title="Blocked people"
        value={count === undefined ? undefined : count === 0 ? 'None' : String(count)}
        onPress={() => setIsOpen(true)}
      />
      {isOpen ? <BlockedPeopleSheet userId={user?.id ?? null} onClose={() => setIsOpen(false)} /> : null}
    </>
  );
}

function BlockedPeopleSheet({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const c = useColors();
  const list = useBlockedList(userId);
  const { pending } = list;

  return (
    <Sheet
      isVisible
      title="Blocked people"
      onClose={onClose}
      footer={pending ? <UndoBar message={`Unblocked ${pending.label}`} onAction={list.undo} /> : undefined}
    >
      {list.state === 'loading' ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading blocked people"
          style={[styles.loading, { backgroundColor: c.raised }]}
        />
      ) : null}
      {list.error ? (
        <View>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {list.error}
          </Text>
          <TextLink label="Try again" onPress={list.refetch} />
        </View>
      ) : null}
      {list.state === 'empty' ? (
        <Text style={[textStyles.body, { color: c.ink }]}>
          You haven’t blocked anyone. You can block a buyer from a lead or the requirements board, the
          person behind a listing from its page, or someone who responded to your requirement.
        </Text>
      ) : null}
      {list.people.map((person) => (
        <View key={person.id} style={styles.row}>
          <View style={styles.words}>
            <Text style={[textStyles.body, { color: c.ink }]}>{person.label}</Text>
            <Text style={[textStyles.caption, { color: c.muted }]}>
              Blocked on {new Date(person.blockedAt).toLocaleDateString('en-IN')}
            </Text>
          </View>
          <TextLink label="Unblock" accessibilityLabel={`Unblock ${person.label}`} onPress={() => list.unblock(person)} />
        </View>
      ))}
      {list.unblockError ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
          {list.unblockError}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  loading: { width: '60%', height: 18, borderRadius: radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  words: { flex: 1 },
});
