import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  ENQUIRY_STATUSES,
  asEnquiryStatus,
  emptyFilterWords,
  waitingWords,
  type EnquiryStatus,
} from './enquiries';
import { EnquiryFeature, EnquiryRow } from './EnquiryCards';
import { useEnquiries } from './useSeller';

/** How far the newest enquiry's card reaches up over the header. */
const OVERLAP = 56;

/**
 * Enquiries to your shop, from Sell or from Account (`my-enquiries`): who asked
 * about what, to call back and mark. Newest first; a new one at the top has its
 * own card. The status filter lives in the URL (`/sell/enquiries?status=new`).
 */
export function EnquiriesPage() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user, uncheckedReason } = useSession();
  const params = useLocalSearchParams<{ status?: string }>();
  const status = asEnquiryStatus(params.status);
  const enquiries = useEnquiries(user?.id ?? null, status);
  const items = enquiries.data?.items ?? [];
  const feature = items[0]?.status === 'new' ? items[0] : null;
  const rest = feature ? items.slice(1) : items;
  const setStatus = (next: EnquiryStatus | null) => router.setParams({ status: next ?? '' });
  // Never cancels a refresh in progress, which would leave old states on screen.
  const loadMore = () => void enquiries.fetchNextPage({ cancelRefetch: false });

  const empty = () => {
    // Say why, instead of loading forever.
    if (uncheckedReason !== null) return <SessionUnchecked />;
    // The only one is already on its own card above.
    if (feature) return null;
    if (enquiries.isPending) {
      return (
        <View style={[styles.inset, styles.loading]}>
          <LoadingSkeleton label="Loading enquiries" variant="row" />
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
    if (status) {
      return (
        <ScreenState
          kind="empty"
          tone="materials"
          {...emptyFilterWords(status)}
          action={{ label: 'Show all', onPress: () => setStatus(null) }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        tone="materials"
        icon="shop"
        title="No enquiries yet"
        message="When a buyer near you asks about something you sell, it appears here and you get a notification."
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
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={rest}
        keyExtractor={(enquiry) => enquiry.id}
        renderItem={({ item, index }) => (
          <View style={styles.inset}>
            <EnquiryRow enquiry={item} isFirst={index === 0} isLast={index === rest.length - 1} />
          </View>
        )}
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'Enquiries', headerShown: false }} />
            <ScreenHeader
              leading="back"
              title="Your enquiries"
              subtitle={waitingWords(enquiries.data?.newCount)}
              tone="materials"
              overlap={feature ? OVERLAP : 0}
            >
              <View style={styles.chips} role="group" accessibilityLabel="Enquiry status">
                <Chip label="All" isSelected={status === null} onPress={() => setStatus(null)} />
                {ENQUIRY_STATUSES.map((each) => (
                  <Chip
                    key={each.id}
                    label={each.label}
                    isSelected={status === each.id}
                    onPress={() => setStatus(each.id)}
                  />
                ))}
              </View>
            </ScreenHeader>
            {feature ? (
              <View style={[styles.inset, styles.feature]}>
                <EnquiryFeature key={feature.id} enquiry={feature} />
              </View>
            ) : null}
            {enquiries.isRefetchError && items.length > 0 ? (
              <View style={styles.inset}>
                <RefreshError
                  message={enquiries.error.message}
                  onRetry={() => void enquiries.refetch()}
                />
              </View>
            ) : null}
            {rest.length > 0 ? <View style={feature ? styles.gap : styles.top} /> : null}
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
  top: { height: 20 },
  loading: { paddingTop: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gap: { height: 16 },
  feature: { marginTop: -OVERLAP },
  more: { paddingTop: 16 },
});
