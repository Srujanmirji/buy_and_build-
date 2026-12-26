import { router, Stack, useSegments } from 'expo-router';
import { AccessibilityInfo, FlatList, StyleSheet, View } from 'react-native';
import { useComparedListings } from '@/features/estate/compare/useCompare';
import { RefreshError } from '@/features/estate/RefreshError';
import { ListingRowCard } from '@/features/estate/ListingRowCard';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { homeMethod } from '@/features/notifications/inbox';
import { useHiddenCodes } from '@/features/reveals/useHiddenCodes';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useRecentCodes } from './recentHomes';
import { isStillWaiting } from './recentStore';

/**
 * The listings this phone opened lately, newest first. Only their codes are
 * kept, so each is read afresh: a new price shows, and one that was sold,
 * rented or taken down drops out, as on the website.
 */
export function RecentlyViewed() {
  const c = useColors();
  const segments = useSegments();
  const tabSpace = useTabBarSpace();
  const { isScrolled, scrolling } = useScrolled();
  const { listings: hidden } = useHiddenCodes();
  const { codes, clear } = useRecentCodes();
  const kept = (codes ?? []).filter((code) => !hidden.has(code));
  // The server has no way to ask for several at once, and there are eight at most.
  const { listings, isLoading, failed, retry } = useComparedListings(kept);
  const live = listings.filter((listing) => listing.isAvailable);
  const isWaiting = isStillWaiting(codes, isLoading, live.length);
  const rows = isWaiting ? [] : live;
  // One clock per render, so every card agrees.
  const now = new Date();

  const clearAll = () => {
    clear();
    AccessibilityInfo.announceForAccessibility('Recently viewed cleared');
  };

  const nothing = isWaiting ? (
    <View style={styles.sides}>
      <LoadingSkeleton label="Loading what you viewed" variant="full" count={1} />
    </View>
  ) : failed.length > 0 ? (
    <ScreenState
      kind="error"
      title="Couldn't load these"
      message="Check your connection, then try again."
      action={{ label: 'Try again', onPress: retry }}
    />
  ) : (
    <ScreenState
      kind="empty"
      title={kept.length > 0 ? 'No longer listed' : 'Nothing viewed yet'}
      message={
        kept.length > 0
          ? 'The listings you viewed have since been rented, sold or taken down.'
          : 'Listings you open appear here, so you can get back to them.'
      }
      // A sibling tab ignores `dismissTo`; see `homeMethod`.
      action={{
        label: 'Browse properties',
        onPress: () => router[homeMethod(segments)]('/properties'),
      }}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ title: 'Recently viewed', headerShown: false }} />
      <FlatList
        {...scrolling}
        data={rows}
        keyExtractor={(listing) => listing.listingCode}
        renderItem={({ item }) => (
          <View style={styles.sides}>
            <ListingRowCard listing={item} now={now} />
          </View>
        )}
        ItemSeparatorComponent={Gap}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader
              leading="back"
              title="Recently viewed"
              subtitle="Kept on this phone only."
              right={
                kept.length > 0 ? (
                  <TextLink
                    label="Clear"
                    accessibilityLabel="Clear recently viewed"
                    onPress={clearAll}
                    isAtEnd
                    isOnHeader
                  />
                ) : undefined
              }
            />
          </View>
        }
        ListEmptyComponent={nothing}
        ListFooterComponent={
          rows.length > 0 && failed.length > 0 ? (
            <View style={[styles.sides, styles.footer]}>
              <RefreshError message="Some could not be loaded." onRetry={retry} />
            </View>
          ) : null
        }
      />
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  header: { marginBottom: 16 },
  sides: { paddingHorizontal: pageEdge },
  gap: { height: 10 },
  footer: { marginTop: 12 },
});
