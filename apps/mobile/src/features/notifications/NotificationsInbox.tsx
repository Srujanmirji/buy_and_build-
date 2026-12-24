import { useMemo, type ReactNode } from 'react';
import { Stack, router, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import type { Notification } from '@buybuild/contracts/types';
import { openSitePage } from '@/features/account/legalLinks';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { minTouch, pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { destinationFor, reachable, sectionsByDay, whenLabel } from './inbox';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from './useNotifications';

/**
 * Notifications: Today and Earlier, newest first, the unread ones brighter
 * and bolder. Tapping marks one read and opens what it is about; Mark all
 * read sits beside Back. New ones join the list on the next refresh
 * instead of interrupting (HIG: Notifications, app in the foreground).
 *
 * The push permission card is not here: it follows a first order or saved
 * search, where the reason is plain (PushProvider, PHASE1_PLAN N4).
 */
export function NotificationsInbox() {
  const tabSpace = useTabBarSpace();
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

  // Above the list, so Back stays in reach and nothing slides behind the clock.
  const screen = (content: ReactNode) => (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        isPinned
        leading="back"
        right={
          unreadCount > 0 ? (
            <TextLink
              label="Mark all read"
              variant="low"
              accessibilityLabel={`Mark all ${unreadCount} read`}
              onPress={() => markAll.mutate()}
              isDisabled={markAll.isPending}
            />
          ) : undefined
        }
      />
      {content}
    </View>
  );
  const title = (
    <Text style={[textStyles.title, styles.title, { color: c.ink }]} accessibilityRole="header">
      Notifications
    </Text>
  );

  if (inbox.isPending) {
    return screen(
      <View style={styles.edges}>
        {title}
        <LoadingRows />
      </View>,
    );
  }

  if (inbox.error && items.length === 0) {
    const isUnsent = isOffline(inbox.error);
    return screen(
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + tabSpace }]} contentInsetAdjustmentBehavior="automatic">
        <View style={styles.edges}>{title}</View>
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
          title={isUnsent ? 'You’re offline' : 'Couldn’t load notifications'}
          message={isUnsent ? 'Notifications need a connection. Check it and try again.' : inbox.error.message}
          action={{ label: 'Try again', onPress: () => void inbox.refetch() }}
        />
      </ScrollView>,
    );
  }

  return screen(
    <SectionList
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.list, { paddingBottom: PAGE_END + tabSpace }]}
      contentInsetAdjustmentBehavior="automatic"
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl {...refreshColors} refreshing={inbox.isRefetching && !inbox.isFetchingNextPage} onRefresh={() => void inbox.refetch()} />}
      onEndReached={() => {
        if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={styles.edges}>
          {title}
          {markAll.error ? (
            <Text style={[textStyles.body, styles.problem, { color: c.danger }]} accessibilityRole="alert">
              {markAll.error.message}
            </Text>
          ) : null}
        </View>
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
          <ActivityIndicator color={c.muted} style={styles.footer} accessibilityLabel="Loading older notifications" />
        ) : inbox.isFetchNextPageError ? (
          <View style={styles.footer}>
            <TextLink label="Couldn’t load older ones. Try again" variant="danger" onPress={() => void inbox.fetchNextPage()} />
          </View>
        ) : inbox.isRefetchError ? (
          // A failed refresh keeps the rows already shown; retrying asks for them again, not for older ones.
          <View style={styles.footer}>
            <TextLink label="Couldn’t refresh. Try again" variant="danger" onPress={() => void inbox.refetch()} />
          </View>
        ) : null
      }
      ItemSeparatorComponent={RowGap}
      renderSectionHeader={({ section }) => (
        <View style={[styles.sectionTitle, section.title === sections[0]?.title && styles.firstSection]}>
          <SectionTitle title={section.title} variant="group" />
        </View>
      )}
      renderItem={({ item }) => <NotificationRow item={item} onPress={() => open(item)} />}
    />,
  );
}

function RowGap() {
  return <View style={styles.gap} />;
}

function NotificationRow({ item, onPress }: { item: Notification; onPress: () => void }) {
  const c = useColors();
  const isUnread = item.readAt === null;
  const when = whenLabel(item.createdAt, new Date());

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      // New or read is drawn by weight and colour, so it is said too.
      accessibilityLabel={`${isUnread ? 'New. ' : ''}${item.title}. ${item.body} ${when}`}
      style={({ pressed }) => [styles.edges, styles.row, pressed && styles.pressed]}
    >
      <View style={styles.titleLine}>
        <Text style={[isUnread ? textStyles.heading : textStyles.heading, styles.words, { color: isUnread ? c.ink : c.muted }]}>
          {item.title}
        </Text>
        <Text style={[textStyles.caption, { color: c.muted }]}>{when}</Text>
      </View>
      <Text style={[textStyles.body, styles.body, { color: isUnread ? c.ink : c.muted }]}>{item.body}</Text>
    </Pressable>
  );
}

/** Still blocks where the words will be. */
function LoadingRows() {
  const c = useColors();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading notifications" style={styles.loading}>
      {[0, 1, 2, 3].map((row) => (
        <View key={row} style={styles.loadingRow}>
          <View style={[styles.loadingTitle, { backgroundColor: c.surface }]} />
          <View style={[styles.loadingLine, { backgroundColor: c.surface }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flexGrow: 1 },
  edges: { paddingHorizontal: pageEdge },
  title: { marginTop: 12 },
  problem: { marginTop: 16 },
  list: { flexGrow: 1 },
  sectionTitle: { paddingHorizontal: pageEdge, paddingTop: 48, paddingBottom: 16 },
  firstSection: { paddingTop: 36 },
  gap: { height: 32 },
  row: { minHeight: minTouch },
  titleLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 },
  words: { flex: 1 },
  body: { marginTop: 2 },
  pressed: { opacity: 0.75 },
  footer: { paddingTop: 32, alignItems: 'center' },
  loading: { marginTop: 40, gap: 32 },
  loadingRow: { gap: 12 },
  loadingTitle: { width: '70%', height: 18, borderRadius: radius.pill },
  loadingLine: { width: '50%', height: 14, borderRadius: radius.pill },
});
