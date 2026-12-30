import { useCallback, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { IconRow } from '@/features/estate/IconRow';
import { NoteCard } from '@/features/estate/NoteCard';
import { Button } from '@/features/ui/Button';
import { RefreshError } from '@/features/estate/RefreshError';
import { BoardCard } from '@/features/requirements/BoardCard';
import { BoardFilterBar } from '@/features/requirements/BoardFilterBar';
import { BoardNothing } from '@/features/requirements/BoardNothing';
import { LockedBoard } from '@/features/requirements/LockedBoard';
import { RespondSheet } from '@/features/requirements/RespondSheet';
import { SharedNumber, type Sent } from '@/features/requirements/SharedNumber';
import {
  NO_BOARD_FILTERS,
  applyAnswered,
  boardFilters,
  hasBoardFilters,
  looserFilters,
  noMatchWords,
  type BoardFilters,
} from '@/features/requirements/board';
import { boardFailure } from '@/features/requirements/requirementState';
import { describeFailure, useBoard } from '@/features/requirements/useRequirements';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const TITLE = 'Buyer requirements';
const PAGE_END = 32;

/**
 * What buyers and tenants are looking for, for the people who can answer.
 * Who may see it is the API's call (403 REQUIREMENTS_FOR_SELLERS): the screen
 * shows that answer as "not eligible yet" and says what is needed, and
 * authorizes nothing itself.
 */
export default function Board() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { user } = useSession();
  // In the route, so Back and a link restore them. `setParams` keeps what it is not given, so a filter is cleared with ''.
  const filters = boardFilters(useLocalSearchParams());
  const setFilters = (change: Partial<BoardFilters>) => router.setParams(change);
  const [answered, setAnswered] = useState<Record<string, string | null>>({});
  const [notice, setNotice] = useState('');
  // Held here, not in a card: a refetch can put another buyer in the card's place mid-message.
  const [answering, setAnswering] = useState<BuyerRequirementForSeller | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const closeSent = useCallback(() => setSent(null), []);
  const board = useBoard(user?.id ?? null, filters);
  useAnnounce(notice);

  if (board.error instanceof ApiError && boardFailure(board.error).kind === 'ineligible') return <LockedBoard />;

  const merged = board.data;
  const items = merged ? applyAnswered(merged.items, answered) : [];
  // The post is gone, so nobody is left to answer. A block made from the sheet closes it itself.
  // ponytail: a post pushed off the last loaded page by newer ones reads as gone too.
  if (answering && merged && !items.some((item) => item.id === answering.id)) setAnswering(null);
  const refreshFailed = Boolean(board.error && merged && !board.isFetchNextPageError);
  const city = filters.city.trim();

  if (sent) return <SharedNumber sent={sent} onClose={closeSent} />;

  const header = (
    <>
      <ScreenHeader
        leading="back"
        title={TITLE}
        subtitle={merged && merged.total > 0 ? `${merged.total} open${city ? ` in ${city}` : ''}` : undefined}
        below={<BoardFilterBar filters={filters} onChange={setFilters} />}
      />
      {notice ? (
        <Text
          style={[textStyles.body, styles.edges, styles.notice, { color: c.danger }]}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {notice}
        </Text>
      ) : null}
      {refreshFailed ? (
        <View style={styles.edges}>
          <RefreshError message={describeFailure(board.error, 'Could not refresh.')} onRetry={() => void board.refetch()} />
        </View>
      ) : null}
    </>
  );

  const footer = () => {
    if (board.isFetchingNextPage) {
      return <ActivityIndicator color={c.muted} style={styles.footer} accessibilityLabel="Loading more requirements" />;
    }
    if (board.isFetchNextPageError) {
      return (
        <View style={styles.edges}>
          <RefreshError message={describeFailure(board.error, 'Could not load more.')} onRetry={() => void board.fetchNextPage()} />
        </View>
      );
    }
    if (!merged) return null;
    return (
      <View style={styles.after}>
        {items.length > 0 ? (
          <NoteCard
            icon="lock"
            title="Buyers stay private"
            message="We never show who they are. You see a number only if they share it and you have responded."
          />
        ) : null}
        <View style={[styles.rows, { backgroundColor: c.page }]}>
          <IconRow
            icon="message"
            title="Buyers who answered you"
            note="Their names and numbers"
            onPress={() => router.push('/requirements/answers')}
          />
        </View>
        {items.length > 0 ? (
          <View style={[styles.offer, { backgroundColor: c.page }]}>
            <View style={styles.offerWords}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>Have a home to offer?</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>Post it, then send it to buyers here.</Text>
            </View>
            <Button label="Post it" size="small" accessibilityLabel="Post a property" onPress={() => router.push('/sell/property')} />
          </View>
        ) : null}
      </View>
    );
  };

  const empty = () => {
    if (board.isPending) {
      return (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading requirements" variant="row" />
        </View>
      );
    }
    if (board.error) {
      return (
        <LoadFailed
          error={board.error}
          title="Couldn’t load requirements"
          message={describeFailure(board.error, 'Could not load requirements.')}
          onRetry={() => void board.refetch()}
        />
      );
    }
    const looser = looserFilters(filters);
    return hasBoardFilters(filters) ? (
      <BoardNothing
        icon="filter"
        title="Nobody wants this just now"
        message={noMatchWords(filters)}
        action={{ label: 'Clear filters', onPress: () => setFilters(NO_BOARD_FILTERS) }}
        rowsTitle={looser.length > 0 ? 'Close to what you picked' : undefined}
      >
        {looser.length > 0
          ? looser.map(({ label, next }) => <IconRow key={label} icon="search" title={label} onPress={() => setFilters(next)} />)
          : null}
      </BoardNothing>
    ) : (
      <BoardNothing
        icon="people"
        title="No buyers here yet"
        message="As soon as someone posts what they want to buy or rent, it shows up here."
        action={{ label: 'Check again', isLoading: board.isRefetching, onPress: () => void board.refetch() }}
        rowsTitle="Get ready for them"
      >
        <IconRow
          icon="camera"
          title="Check your listings"
          note="Clear photos, the right price, and live when buyers come"
          // A `push` from this stack would lay a second set of tabs over the first.
          onPress={() => router.dismissTo('/sell/listings', { withAnchor: true })}
        />
        <IconRow icon="plus" title="Post a property" note="You can send it with your reply" onPress={() => router.push('/sell/property')} />
      </BoardNothing>
    );
  };

  return (
    <>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        data={items}
        keyExtractor={(requirement) => requirement.id}
        renderItem={({ item }) => (
          <View style={[styles.edges, styles.next]}>
            <BoardCard
              requirement={item}
              isCityShown={city === ''}
              isJustSent={item.id in answered}
              onRespond={() => setAnswering(item)}
            />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (board.hasNextPage && !board.isFetchingNextPage && !board.isFetchNextPageError) void board.fetchNextPage();
        }}
        refreshControl={
          <PullToRefresh
            onRefresh={() => board.refetch()}
          />
        }
      />
      <StatusBarCover />
      {answering ? (
        <RespondSheet
          key={answering.id}
          requirement={answering}
          onClose={() => setAnswering(null)}
          onResponded={({ buyerPhone }, message, listing) => {
            setAnswering(null);
            setNotice('');
            setAnswered((current) => ({ ...current, [answering.id]: buyerPhone }));
            if (buyerPhone) setSent({ requirement: answering, phone: buyerPhone, message, listing });
          }}
          onStale={(message) => {
            setAnswering(null);
            setNotice(message);
            void board.refetch();
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  edges: { paddingHorizontal: pageEdge },
  notice: { marginTop: 12 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 16 },
  next: { marginTop: 12 },
  footer: { marginVertical: 16 },
  after: { marginTop: 12, paddingHorizontal: pageEdge, gap: 12 },
  offer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  offerWords: { flexGrow: 1, flexShrink: 1, flexBasis: 180 },
  rows: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderCurve: 'continuous' },
});
