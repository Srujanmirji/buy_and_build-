import { useCallback, useState } from 'react';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bySend } from '@buybuild/utils/enquiry-sends';
import { openSitePage } from '@/features/account/legalLinks';
import { PushSwitch } from '@/features/account/PushSwitch';
import { RefreshError } from '@/features/estate/RefreshError';
import { BAR_HEIGHT, tabBarBottom } from '@/features/navigation/barMetrics';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { usePush } from '@/features/notifications/PushProvider';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { UndoBar } from '@/features/ui/UndoBar';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  ENQUIRY_STATUSES,
  asEnquiryStatus,
  emptyFilterWords,
  emptyInboxWords,
  isAlertsOffered,
  isNotSeller,
  sendStatus,
  waitingWords,
  type EnquiryStatus,
} from './enquiries';
import { EnquiryFeature, EnquiryRow } from './EnquiryCards';
import { useEnquiries, useFreshEnquiries, useHasShop, useSetEnquiryStatus } from './useSeller';

/** Room for the Undo bar, so that it covers nothing at the end of the page. */
const UNDO_SPACE = 72;

/**
 * Enquiries to your shop, from Sell or from Account (`my-enquiries`): who asked
 * about what, to call back and mark. Newest first; a new one at the top has its
 * own card. The status filter lives in the URL (`/sell/enquiries?status=new`).
 */
export function EnquiriesPage() {
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { user, uncheckedReason } = useSession();
  const params = useLocalSearchParams<{ status?: string }>();
  const status = asEnquiryStatus(params.status);
  const enquiries = useEnquiries(user?.id ?? null, status);
  useFreshEnquiries();
  const items = enquiries.data?.items ?? [];
  const hasNoShop = items.length === 0 && isNotSeller(enquiries.error);
  const push = usePush();
  // Not read from the list, which has no answer yet while a filter loads.
  const hasShop = useHasShop(user?.id ?? null);
  const offersAlerts = isAlertsOffered({
    isPushAvailable,
    isReady: push.isReady,
    isEnabled: push.isEnabled,
    hasShop,
  });
  // Once offered it stays for the visit, so the switch is not taken away as it is turned on.
  const [wasOffered, setOffered] = useState(false);
  if (offersAlerts && !wasOffered) setOffered(true);
  const showsAlerts = hasShop && !hasNoShop && (wasOffered || offersAlerts);
  const setStatus = (next: EnquiryStatus | null) => router.setParams({ status: next ?? '' });
  // Never cancels a refresh in progress, which would leave old states on screen.
  const loadMore = () => void enquiries.fetchNextPage({ cancelRefetch: false });
  // One tap marks a send as called, so it can be taken back from here.
  const [called, setCalled] = useState<{ id: string; who: string } | null>(null);
  // It goes on leaving the page, as on Your list.
  useFocusEffect(useCallback(() => () => setCalled(null), []));
  const undoing = useSetEnquiryStatus();
  const forget = (id: string) => setCalled((now: typeof called) => (now?.id === id ? null : now));
  const onMarked = (next: EnquiryStatus, id: string, who: string) => {
    if (next !== 'called') return forget(id);
    undoing.reset();
    setCalled({ id, who });
  };
  const undo = (id: string) => {
    if (!undoing.isPending) {
      undoing.mutate({ enquiryId: id, status: 'new' }, { onSuccess: () => forget(id) });
    }
  };

  const empty = () => {
    // Say why, instead of loading forever.
    if (uncheckedReason !== null) return <SessionUnchecked />;
    if (enquiries.isPending) {
      return (
        <View style={[styles.inset, styles.loading]}>
          <LoadingSkeleton label="Loading enquiries" variant="row" />
        </View>
      );
    }
    if (hasNoShop) {
      return (
        <ScreenState
          kind="empty"
          icon="shop"
          title="No shop on this account yet"
          message="Buyers’ enquiries come here once our team has approved your shop. You can apply, or check your application, on our website."
          action={{ label: 'Open our website', onPress: () => openSitePage('/seller') }}
        />
      );
    }
    if (enquiries.error) {
      const isUnsent = isOffline(enquiries.error);
      return (
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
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
          {...emptyFilterWords(status)}
          action={{ label: 'Show all', onPress: () => setStatus(null) }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        icon="shop"
        title="No enquiries yet"
        message={emptyInboxWords(isPushAvailable && push.isEnabled)}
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
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={[
          styles.page,
          { paddingBottom: PAGE_END + tabSpace + (called ? UNDO_SPACE : 0) },
        ]}
        data={bySend(items)}
        keyExtractor={(rows) => rows[0].id}
        renderItem={({ item, index }) => (
          <View style={styles.inset}>
            {/* A new one at the top has a large Call. */}
            {index === 0 && sendStatus(item) === 'new' ? (
              <EnquiryFeature rows={item} onMarked={onMarked} />
            ) : (
              <EnquiryRow rows={item} onMarked={onMarked} />
            )}
          </View>
        )}
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'Enquiries', headerShown: false }} />
            <ScreenHeader
              leading="back"
              title="Your enquiries"
              subtitle={hasNoShop ? undefined : waitingWords(enquiries.data?.newCount)}
            >
              {hasNoShop ? undefined : (
                <View style={styles.chips} role="group" accessibilityLabel="Enquiry status">
                  <Chip
                    label="All"
                    isOnHeader
                    isSelected={status === null}
                    onPress={() => setStatus(null)}
                  />
                  {ENQUIRY_STATUSES.map((each) => (
                    <Chip
                      key={each.id}
                      label={each.label}
                      isSelected={status === each.id}
                      isOnHeader
                      onPress={() => setStatus(each.id)}
                    />
                  ))}
                </View>
              )}
            </ScreenHeader>
            {showsAlerts ? (
              <View style={[styles.inset, styles.alerts]}>
                <Text style={[textStyles.body, { color: c.ink }]}>Turn this on so you know when a buyer asks.</Text>
                <PushSwitch />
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
        refreshControl={<PullToRefresh onRefresh={() => enquiries.refetch()} />}
      />
      {called ? (
        <View
          style={[
            styles.undo,
            {
              bottom: tabBarBottom(insets.bottom, process.env.EXPO_OS) + BAR_HEIGHT + 12,
              left: pageEdge + insets.left,
              right: pageEdge + insets.right,
            },
          ]}
        >
          <UndoBar
            message={
              undoing.error
                ? `Couldn’t undo. ${undoing.error.message}`
                : `Marked ${called.who} as called`
            }
            onAction={() => undo(called.id)}
            onDismiss={() => setCalled(null)}
          />
        </View>
      ) : null}
      <StatusBarCover />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  loading: { paddingTop: 20 },
  alerts: { paddingTop: 16, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  more: { paddingTop: 16 },
  undo: { position: 'absolute' },
});
