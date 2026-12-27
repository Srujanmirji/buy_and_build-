import { Redirect, Stack, useSegments } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isCramped } from '@/features/account/layoutRules';
import { NoteCard } from '@/features/estate/NoteCard';
import { accountPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { UndoBar } from '@/features/ui/UndoBar';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconLine, InfoRow } from './CardParts';
import { useBlockedList } from './useBlocks';

/** Kept free under the last thing while the Undo bar is up. */
const UNDO_ROOM = 72;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const EFFECTS: readonly { icon: IconName; words: string }[] = [
  { icon: 'phone', words: 'They cannot see your number or write to you' },
  { icon: 'home', words: 'Their homes and businesses leave your app' },
  { icon: 'people', words: 'They leave your Leads' },
  { icon: 'bellOff', words: 'They are not told' },
];
const PLACES: readonly { icon: IconName; title: string; note: string }[] = [
  { icon: 'home', title: 'On a home', note: 'Tap Report, then Block' },
  { icon: 'people', title: 'In your Leads', note: 'Open the buyer, then Block' },
  { icon: 'pencil', title: 'In buyer requirements', note: 'Tap Report or block on the post' },
  { icon: 'message', title: 'On an answer to your requirement', note: 'Tap Report or block' },
];

/** By hand: an engine without full locale data quietly prints another format. */
function blockedOn(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Blocked people, a page under Account (App Review 1.2): who was blocked, and
 * the way back. Named by what the user saw, never by a number.
 */
export function BlockedPeople() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const segments = useSegments();
  const { user, isRestoring, uncheckedReason } = useSession();
  const list = useBlockedList(user?.id ?? null);
  const { isScrolled, scrolling } = useScrolled();
  const { pending } = list;

  if (!isRestoring && !user && uncheckedReason === null) return <Redirect href={accountPath(segments)} />;

  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  // iPhone's scroll views add the bottom inset back to `tabSpace`; this bar is outside them.
  const barTop = tabSpace + (process.env.EXPO_OS === 'ios' ? insets.bottom : 0);

  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace + (pending ? UNDO_ROOM : 0) }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={list.isRefreshing} onRefresh={list.refetch} {...refreshColors} />}
        {...scrolling}
      >
        <ScreenHeader
          leading="back"
          title="Blocked people"
          subtitle={list.people.length > 0 ? `${list.people.length} ${list.people.length === 1 ? 'person' : 'people'}` : undefined}
        />
        {uncheckedReason !== null ? (
          <SessionUnchecked />
        ) : (
          <>
            {list.state === 'error' ? (
              <ScreenState
                kind="error"
                title="Couldn’t load blocked people"
                message={list.error ?? ''}
                action={{ label: 'Try again', onPress: list.refetch }}
              />
            ) : null}
            <View style={[sides, styles.stack]}>
              {list.state === 'loading' ? (
                <LoadingSkeleton label="Loading blocked people" variant="row" count={2} />
              ) : null}
              {list.state === 'ready' ? (
                <View style={[styles.card, { backgroundColor: c.page }]}>
                  <List list={list} />
                </View>
              ) : null}
              {list.state === 'empty' ? (
                <View>
                  <HousePanel icon="block" title="No one blocked" message="You haven’t blocked anyone." />
                  {list.error ? <ReloadError message={list.error} onRetry={list.refetch} /> : null}
                </View>
              ) : null}
              {list.state !== 'ready' && list.unblockError ? <UnblockError message={list.unblockError} /> : null}
              <Places />
            </View>
          </>
        )}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      {/* Outside the list: it stays while the last person's row is already gone. */}
      {pending ? (
        <View style={[styles.undo, { bottom: Math.max(barTop, insets.bottom) + 8 }]}>
          <UndoBar message={`Unblocked ${pending.label}`} onAction={list.undo} />
        </View>
      ) : null}
    </View>
  );
}

function List({ list }: { list: ReturnType<typeof useBlockedList> }) {
  return (
    <>
      {list.error ? <ReloadError message={list.error} onRetry={list.refetch} /> : null}
      {list.people.map((person, index) => (
        <Person key={person.id} person={person} isFirst={index === 0} onUnblock={() => list.unblock(person)} />
      ))}
      {list.unblockError ? <UnblockError message={list.unblockError} /> : null}
    </>
  );
}

/** Over what was already loaded: a reload that failed. */
function ReloadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const c = useColors();
  return (
    <View style={styles.notice}>
      <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
        {message}
      </Text>
      <TextLink label="Try again" onPress={onRetry} />
    </View>
  );
}

type BlockedPerson = ReturnType<typeof useBlockedList>['people'][number];

function Person({ person, isFirst, onUnblock }: { person: BlockedPerson; isFirst: boolean; onUnblock: () => void }) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // With large text the button beside the name leaves it a few letters wide.
  const isStacked = isCramped(width, fontScale);
  const unblock = (
    <Button label="Unblock" variant="soft" size="small" accessibilityLabel={`Unblock ${person.label}`} onPress={onUnblock} />
  );
  return (
    <View style={[styles.row, !isFirst && [styles.rule, { borderTopColor: c.line }]]}>
      <View
        style={[styles.initial, { backgroundColor: c.tint }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={[textStyles.price, { color: c.ink }]} maxFontSizeMultiplier={1.4}>{person.label.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{person.label}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{`Blocked on ${blockedOn(person.blockedAt)}`}</Text>
        {isStacked ? <View style={styles.under}>{unblock}</View> : null}
      </View>
      {isStacked ? null : unblock}
    </View>
  );
}

function UnblockError({ message }: { message: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.body, styles.notice, { color: c.danger }]} accessibilityRole="alert">
      {message}
    </Text>
  );
}

function Places() {
  const c = useColors();
  const card = [styles.card, { backgroundColor: c.page }];
  return (
    <>
      <SectionTitle title="What blocking does" />
      <View style={card}>
        {EFFECTS.map((effect) => (
          <IconLine key={effect.words} {...effect} />
        ))}
      </View>
      {/* A block made on a post or an answer is narrower. */}
      <Text style={[textStyles.note, { color: c.muted }]}>
        Blocked from a requirement or an answer to one, they stay in your Leads and their homes still show.
      </Text>
      <SectionTitle title="Where you can block someone" />
      <View style={card}>
        {PLACES.map((place) => (
          <InfoRow key={place.title} {...place} />
        ))}
      </View>
      <NoteCard
        isPlain
        icon="refresh"
        title="Unblocked by mistake?"
        message="Tap Undo at the bottom of the page. It stays there for a few seconds."
      />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  stack: { paddingTop: 16, gap: 12 },
  card: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.card, borderCurve: 'continuous' },
  notice: { paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rule: { borderTopWidth: 1 },
  initial: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  words: { flex: 1 },
  under: { marginTop: 10 },
  undo: { position: 'absolute', left: pageEdge, right: pageEdge },
});
