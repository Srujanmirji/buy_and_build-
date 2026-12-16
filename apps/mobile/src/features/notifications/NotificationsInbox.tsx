import { useMemo } from 'react';
import { Stack, router, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import type { Notification } from '@buybuild/contracts/types';
import { openSitePage } from '@/features/account/legalLinks';
import { isNetworkFailure } from '@/features/auth/signIn';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { fonts, minTouch, textStyles } from '@/lib/theme';
import { destinationFor, reachable, sectionsByDay, whenLabel } from './inbox';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from './useNotifications';

const DOT = 8;

/**
 * Notifications (screen 20): Today and Earlier, newest first, an unread dot
 * and a bold title. Tapping marks it read and opens what it is about; Mark all
 * read sits in the navigation bar. New ones join the list on the next refresh
 * instead of interrupting (HIG: Notifications, app in the foreground).
 *
 * The push permission card is not here: it follows a first order or saved
 * search, where the reason is plain (PushProvider, PHASE1_PLAN N4).
 */
export function NotificationsInbox() {
  const c = useColors();
  const { user } = useSession();
  const inbox = useNotifications(user?.id ?? null);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = useMemo(() => inbox.data?.pages.flatMap((page) => page.items) ?? [], [inbox.data]);
  // Pages can overlap when new notifications arrive between loads; one row per id.
  const unique = useMemo(() => items.filter((item, index) => items.findIndex((other) => other.id === item.id) === index), [items]);
  const sections = useMemo(() => sectionsByDay(unique, new Date()), [unique]);
  const unreadCount = inbox.data?.pages[0]?.unreadCount ?? 0;

  const open = (item: Notification) => {
    if (item.readAt === null) markRead.mutate(item.id);
    const linked = destinationFor(item.link);
    if (linked === null) return;
    const destination = reachable(linked, MATERIALS_ORDERING);
    if ('app' in destination) router.push(destination.app as Href, { withAnchor: true });
    else openSitePage(destination.site);
  };

  const header = (
    <Stack.Screen
      options={{
        title: 'Notifications',
        headerRight:
          unreadCount > 0
            ? () => (
                <Pressable
                  onPress={() => markAll.mutate()}
                  disabled={markAll.isPending}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark all ${unreadCount} read`}
                  hitSlop={8}
                  style={styles.headerButton}
                >
                  <Text style={[textStyles.subheadline, styles.strong, { color: c.actionText }]}>Mark all read</Text>
                </Pressable>
              )
            : undefined,
      }}
    />
  );

  if (inbox.isPending) {
    return (
      <View style={[styles.state, { backgroundColor: c.page }]}>
        {header}
        <LoadingSkeleton label="Loading notifications" variant="row" count={4} />
      </View>
    );
  }

  if (inbox.error && items.length === 0) {
    const isOffline = isNetworkFailure(inbox.error);
    return (
      <View style={[styles.fill, { backgroundColor: c.page }]}>
        {header}
        <ScreenState
          kind={isOffline ? 'offline' : 'error'}
          title={isOffline ? 'You’re offline' : 'Couldn’t load notifications'}
          message={
            isOffline
              ? 'Notifications need a connection. Saved homes and your orders still open from this phone.'
              : inbox.error.message
          }
          action={{ label: 'Try again', onPress: () => void inbox.refetch() }}
        />
      </View>
    );
  }

  return (
    <SectionList
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.list}
      contentInsetAdjustmentBehavior="automatic"
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={inbox.isRefetching && !inbox.isFetchingNextPage} onRefresh={() => void inbox.refetch()} />}
      onEndReached={() => {
        if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <>
          {header}
          {markAll.error ? (
            <Text style={[textStyles.subheadline, styles.pad, { color: c.error }]} accessibilityRole="alert">
              {markAll.error.message}
            </Text>
          ) : null}
        </>
      }
      ListEmptyComponent={
        <ScreenState
          kind="empty"
          title="No notifications yet"
          message={
            MATERIALS_ORDERING
              ? 'Order updates, enquiries about your listings and listing reviews will appear here.'
              : 'Enquiries about your listings and listing reviews will appear here.'
          }
          action={{ label: 'Browse homes', onPress: () => router.push('/properties') }}
        />
      }
      ListFooterComponent={
        inbox.isFetchingNextPage ? (
          <ActivityIndicator style={styles.pad} accessibilityLabel="Loading older notifications" />
        ) : inbox.isFetchNextPageError ? (
          <Pressable onPress={() => void inbox.fetchNextPage()} accessibilityRole="button" style={styles.footerButton}>
            <Text style={[textStyles.subheadline, { color: c.error }]}>Couldn’t load older ones. Try again</Text>
          </Pressable>
        ) : inbox.isRefetchError ? (
          // A failed refresh keeps the rows already shown; retrying asks for them again, not for older ones.
          <Pressable onPress={() => void inbox.refetch()} accessibilityRole="button" style={styles.footerButton}>
            <Text style={[textStyles.subheadline, { color: c.error }]}>Couldn’t refresh. Try again</Text>
          </Pressable>
        ) : null
      }
      renderSectionHeader={({ section }) => (
        <Text style={[textStyles.caption, styles.sectionTitle, { color: c.muted }]} accessibilityRole="header">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => <NotificationRow item={item} onPress={() => open(item)} />}
    />
  );
}

function NotificationRow({ item, onPress }: { item: Notification; onPress: () => void }) {
  const c = useColors();
  const isUnread = item.readAt === null;
  const when = whenLabel(item.createdAt, new Date());

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${isUnread ? 'Unread. ' : ''}${item.title}. ${item.body} ${when}`}
      style={({ pressed }) => [styles.row, { borderBottomColor: c.border }, pressed && { backgroundColor: c.surfaceDim }]}
    >
      {/* The dot is colour plus the bold title, never colour alone. */}
      <View style={[styles.dot, { backgroundColor: isUnread ? c.orange : 'transparent' }]} />
      <View style={styles.words}>
        <View style={styles.titleLine}>
          <Text style={[textStyles.headline, styles.title, { color: c.ink }, !isUnread && styles.read]}>{item.title}</Text>
          <Text style={[textStyles.footnote, { color: c.muted }]}>{when}</Text>
        </View>
        <Text style={[textStyles.subheadline, { color: c.muted }]}>{item.body}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flex: 1, padding: 16 },
  list: { flexGrow: 1, paddingBottom: 32 },
  pad: { paddingHorizontal: 16, paddingVertical: 12 },
  strong: { fontFamily: fonts.semibold },
  headerButton: { minHeight: minTouch, justifyContent: 'center' },
  footerButton: { minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { textTransform: 'uppercase', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 6 },
  row: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: minTouch,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: 7 },
  words: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flex: 1 },
  read: { fontFamily: fonts.regular },
});
