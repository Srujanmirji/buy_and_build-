import { Stack, router, useSegments } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { tabMethod } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SENT_OVERLAP, SentFeature, SentRow } from './SentEnquiryCards';
import { useMyEnquiries } from './useMarketplace';

/**
 * The material enquiries this account sent: what was asked, when, and which
 * shops. No status: the shop's "called" is its own note.
 */
export function MyEnquiriesPage() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const segments = useSegments();
  const { user, uncheckedReason } = useSession();
  const enquiries = useMyEnquiries(user?.id ?? null);
  const [feature, ...rest] = enquiries.data ?? [];
  // Never cancels a refresh in progress, which would leave old rows on screen.
  const loadMore = () => void enquiries.fetchNextPage({ cancelRefetch: false });

  const empty = () => {
    // Say why, instead of loading forever.
    if (uncheckedReason !== null) return <SessionUnchecked />;
    // The only one is already on its own card above.
    if (feature) return null;
    if (enquiries.isPending) {
      return (
        <View style={[styles.inset, styles.loading]}>
          <LoadingSkeleton label="Loading your enquiries" variant="row" count={2} />
        </View>
      );
    }
    if (enquiries.error) {
      const isUnsent = isOffline(enquiries.error);
      return (
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
          tone="materials"
          title={isUnsent ? 'You seem to be offline' : 'Couldn’t load your enquiries'}
          message={isUnsent ? 'Check your connection and try again.' : enquiries.error.message}
          action={{ label: 'Try again', onPress: () => void enquiries.refetch() }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        tone="materials"
        icon="shop"
        title="No enquiries yet"
        message="When you ask a shop for a price, it shows here."
        action={{
          label: 'Browse materials',
          onPress: () => router[tabMethod(segments, 'materials')]('/materials', { withAnchor: true }),
        }}
      />
    );
  };

  const footer = () => {
    if (enquiries.isFetchingNextPage) {
      return <ActivityIndicator color={c.muted} accessibilityLabel="Loading more enquiries" />;
    }
    if (!enquiries.hasNextPage) return null;
    return (
      <View style={[styles.inset, styles.more]}>
        {enquiries.isFetchNextPageError ? (
          <RefreshError message={enquiries.error.message} onRetry={loadMore} />
        ) : (
          <Button label="Load more" variant="quiet" onPress={loadMore} />
        )}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={rest}
        keyExtractor={(enquiry) => enquiry.id}
        renderItem={({ item }) => (
          <View style={[styles.inset, styles.item]}>
            <SentRow enquiry={item} />
          </View>
        )}
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'My enquiries', headerShown: false }} />
            <ScreenHeader
              leading="back"
              title="My enquiries"
              subtitle="Shops call the number on your account."
              tone="materials"
              overlap={feature ? SENT_OVERLAP : 0}
            />
            {feature ? (
              <View style={styles.inset}>
                <SentFeature enquiry={feature} />
              </View>
            ) : null}
            {enquiries.isRefetchError && feature ? (
              <View style={styles.inset}>
                <RefreshError
                  message={enquiries.error.message}
                  onRetry={() => void enquiries.refetch()}
                />
              </View>
            ) : null}
            {rest.length > 0 ? (
              <View style={[styles.inset, styles.earlier]}>
                <SectionTitle title="Earlier" />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (
            enquiries.hasNextPage &&
            !enquiries.isFetchingNextPage &&
            !enquiries.isFetchNextPageError
          ) {
            loadMore();
          }
        }}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={enquiries.isRefetching && !enquiries.isFetchingNextPage}
            onRefresh={() => void enquiries.refetch()}
          />
        }
      />
      <StatusBarCover tone="materials" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  loading: { paddingTop: 20 },
  earlier: { marginTop: 32, marginBottom: 14 },
  item: { marginBottom: 12 },
  more: { paddingTop: 4 },
});
