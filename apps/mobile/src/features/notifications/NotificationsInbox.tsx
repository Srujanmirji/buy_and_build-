import { useMemo, type ReactNode } from 'react';
import { Stack, router, type Href, useSegments } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Notification } from '@buybuild/contracts/types';
import { openSitePage } from '@/features/account/legalLinks';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { ownListPath } from '@/features/navigation/sections';
import { destinationFor, reachable, sectionsByDay } from './inbox';
import { EarlierRow, TodayRow } from './NotificationRows';
import { NotificationsEmpty } from './NotificationsEmpty';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from './useNotifications';

/** How far Today's card reaches up into the header. */
const LIFT = 96;

/**
 * Notifications: Today on a card over the header, then Earlier, newest first,
 * the unread ones marked New. Tapping marks one read and opens what it is
 * about; Mark all read sits beside Back. New ones join the list on the next
 * refresh instead of interrupting (HIG: Notifications, app in the foreground).
 *
 * The push permission card is not here: it follows a first order or saved
 * search, where the reason is plain (PushProvider, PHASE1_PLAN N4).
 */
export function NotificationsInbox() {
  const segments = useSegments();
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { user } = useSession();
  const inbox = useNotifications(user?.id ?? null);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const { isScrolled, scrolling } = useScrolled();

  const items = useMemo(() => inbox.data?.pages.flatMap((page) => page.items) ?? [], [inbox.data]);
  // Pages can overlap when new notifications arrive between loads; one row per id.
  const unique = useMemo(() => items.filter((item, index) => items.findIndex((other) => other.id === item.id) === index), [items]);
  const sections = useMemo(() => sectionsByDay(unique, new Date()), [unique]);
  const today = sections.find((section) => section.title === 'Today')?.data ?? [];
  const earlier = sections.find((section) => section.title === 'Earlier')?.data ?? [];
  const unreadCount = inbox.data?.pages[0]?.unreadCount ?? 0;

  const open = (item: Notification) => {
    if (item.readAt === null) markRead.mutate(item.id);
    const linked = destinationFor(item.link);
    if (linked === null) return;
    const destination = reachable(linked, MATERIALS_ORDERING);
    if ('app' in destination) {
      // Support messages have a copy in the Account tab, which keeps the bar.
      const path = destination.app === '/support' ? ownListPath(segments, '/support') : destination.app;
      router.push(path as Href, { withAnchor: true });
    }
    else openSitePage(destination.site);
  };

  // The header scrolls with the page, so that Today's card can sit over it.
  const header = (
    <ScreenHeader
      tone="properties"
      leading="back"
      title="Notifications"
      overlap={today.length > 0 ? LIFT : 0}
      right={
        unreadCount > 0 ? (
          <TextLink
            label="Mark all read"
            accessibilityLabel={`Mark all ${unreadCount} read`}
            onPress={() => markAll.mutate()}
            isDisabled={markAll.isPending}
          />
        ) : undefined
      }
    >
      {markAll.error ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
          {markAll.error.message}
        </Text>
      ) : undefined}
    </ScreenHeader>
  );

  const frame = (content: ReactNode) => (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      {content}
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
  const refresh = (
    <RefreshControl
      {...refreshColors}
      refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
      onRefresh={() => void inbox.refetch()}
      // Android draws under the status bar; iPhone insets the scroll view itself.
      progressViewOffset={process.env.EXPO_OS === 'android' ? insets.top : 0}
    />
  );

  if (unique.length === 0) {
    const isUnsent = inbox.error !== null && isOffline(inbox.error);
    return frame(
      <ScrollView
        {...scrolling}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={inbox.isPending || inbox.error ? undefined : refresh}
      >
        {header}
        {inbox.isPending ? (
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading notifications" variant="row" count={4} />
          </View>
        ) : inbox.error ? (
          <ScreenState
            kind={isUnsent ? 'offline' : 'error'}
            title={isUnsent ? 'You’re offline' : 'Couldn’t load notifications'}
            message={isUnsent ? 'Notifications need a connection. Check it and try again.' : inbox.error.message}
            action={{ label: 'Try again', onPress: () => void inbox.refetch() }}
          />
        ) : (
          <NotificationsEmpty />
        )}
      </ScrollView>,
    );
  }

  return frame(
    <FlatList
      {...scrolling}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      data={earlier}
      keyExtractor={(item) => item.id}
      refreshControl={refresh}
      onEndReached={() => {
        if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <>
          {header}
          {today.length > 0 ? <TodayCard items={today} onOpen={open} /> : null}
          {earlier.length > 0 ? (
            <Text style={[textStyles.titleSmall, styles.earlierTitle, { color: c.ink }]} accessibilityRole="header">
              Earlier
            </Text>
          ) : null}
        </>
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
        ) : earlier.length === 0 && inbox.hasNextPage ? (
          // With no Earlier rows yet there may be nothing to scroll to the end of.
          <View style={styles.footer}>
            <TextLink label="Load older" onPress={() => void inbox.fetchNextPage()} />
          </View>
        ) : null
      }
      // One bordered card, drawn a row at a time so a long history stays virtualised.
      renderItem={({ item, index }) => (
        <View
          style={[
            styles.segment,
            { borderColor: c.line },
            index === 0 && styles.firstSegment,
            index === earlier.length - 1 && styles.lastSegment,
          ]}
        >
          <EarlierRow item={item} isDivided={index > 0} onPress={() => open(item)} />
        </View>
      )}
    />,
  );
}

function TodayCard({ items, onOpen }: { items: Notification[]; onOpen: (item: Notification) => void }) {
  const c = useColors();
  return (
    <View style={styles.edges}>
      <OverlapCard lift={LIFT}>
        <View style={styles.today}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
            Today
          </Text>
          {items.map((item, index) => (
            <TodayRow key={item.id} item={item} isDivided={index > 0} onPress={() => onOpen(item)} />
          ))}
        </View>
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flexGrow: 1 },
  edges: { paddingHorizontal: pageEdge },
  loading: { paddingTop: 20, paddingHorizontal: pageEdge },
  // The card pads 16 all round; this one is drawn with 18, 18 and 4.
  today: { marginTop: 2, marginHorizontal: 2, marginBottom: -12 },
  earlierTitle: { paddingTop: 36, paddingBottom: 14, paddingHorizontal: pageEdge },
  segment: { marginHorizontal: pageEdge, paddingHorizontal: 16, borderLeftWidth: 1, borderRightWidth: 1 },
  firstSegment: { borderTopWidth: 1, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  lastSegment: { borderBottomWidth: 1, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  footer: { paddingTop: 32, alignItems: 'center' },
});
