import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { RefreshError } from '@/features/estate/RefreshError';
import { BoardCard } from '@/features/requirements/BoardCard';
import { BoardFilterBar } from '@/features/requirements/BoardFilterBar';
import { BoardNothing } from '@/features/requirements/BoardNothing';
import { LockedBoard } from '@/features/requirements/LockedBoard';
import { RespondSheet } from '@/features/requirements/RespondSheet';
import { NO_BOARD_FILTERS, applyAnswered, hasBoardFilters, type BoardFilters } from '@/features/requirements/board';
import { priceLine, requirementTitle } from '@/features/requirements/requirementDisplay';
import { boardFailure } from '@/features/requirements/requirementState';
import { describeFailure, useBoard } from '@/features/requirements/useRequirements';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const TITLE = 'Buyer requirements';
const PAGE_END = 32;
/** How far the first card reaches up over the tinted header. */
const LIFT = 136;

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
  const [filters, setFilters] = useState<BoardFilters>(NO_BOARD_FILTERS);
  const [answered, setAnswered] = useState<Record<string, string | null>>({});
  const [notice, setNotice] = useState('');
  // Held here, not in a card: a refetch can put another buyer in the card's place mid-message.
  const [answering, setAnswering] = useState<BuyerRequirementForSeller | null>(null);
  const board = useBoard(user?.id ?? null, filters);
  useAnnounce(notice);

  if (board.error instanceof ApiError && boardFailure(board.error).kind === 'ineligible') return <LockedBoard />;

  const merged = board.data;
  const items = merged ? applyAnswered(merged.items, answered) : [];
  const [first, ...others] = items;
  // The post is gone, so nobody is left to answer. A block made from the sheet closes it itself.
  // ponytail: a post pushed off the last loaded page by newer ones reads as gone too.
  if (answering && merged && !items.some((item) => item.id === answering.id)) setAnswering(null);
  const refreshFailed = Boolean(board.error && merged && !board.isFetchNextPageError);
  // Words between the header and the first card need the room the card would cover.
  const lift = first && !notice && !refreshFailed ? LIFT : 0;
  // The fuller wording is drawn where there is nothing to read yet, or a number to read.
  const isExplaining = (merged !== undefined && items.length === 0) || items.some((item) => item.buyerPhone);

  const card = (requirement: (typeof items)[number], isFirst: boolean) => (
    <BoardCard
      key={requirement.id}
      requirement={requirement}
      isFirst={isFirst}
      isCityShown={filters.city === ''}
      isJustSent={requirement.id in answered}
      onRespond={() => setAnswering(requirement)}
    />
  );

  const header = (
    <>
      <ScreenHeader
        tone="properties"
        leading="back"
        title={TITLE}
        subtitle={
          isExplaining
            ? 'You never see who they are. A buyer’s number reaches you only if they chose to share it and you have responded.'
            : 'What people want to buy or rent. A number shows only if they share it.'
        }
        // 4 less than the card climbs, so it sits 20 under the pills.
        overlap={lift ? lift - 4 : 0}
      >
        <BoardFilterBar filters={filters} onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))} />
        <TextLink label="Buyers who answered you" variant="strong" onPress={() => router.push('/requirements/answers')} />
      </ScreenHeader>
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
      {/* In the header, not the list, so that it can lie over the tint. */}
      {first ? <View style={[styles.edges, lift ? { marginTop: -lift } : styles.apart]}>{card(first, true)}</View> : null}
    </>
  );

  const empty = () => {
    if (first) return null;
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
    return hasBoardFilters(filters) ? (
      <BoardNothing
        kind="noMatch"
        title="No requirements match"
        message="Try another city or kind of property, or clear the filters."
        action={{ label: 'Clear filters', onPress: () => setFilters(NO_BOARD_FILTERS) }}
      />
    ) : (
      <BoardNothing
        kind="empty"
        title="No open requirements yet"
        message="When a buyer or tenant posts what they are looking for, it appears here. Pull down to check again."
      />
    );
  };

  return (
    <>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        data={others}
        keyExtractor={(requirement) => requirement.id}
        renderItem={({ item, index }) => <View style={[styles.edges, index === 0 ? styles.apart : styles.next]}>{card(item, false)}</View>}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          board.isFetchingNextPage ? (
            <ActivityIndicator color={c.muted} style={styles.footer} accessibilityLabel="Loading more requirements" />
          ) : board.isFetchNextPageError ? (
            <View style={styles.edges}>
              <RefreshError message={describeFailure(board.error, 'Could not load more.')} onRetry={() => void board.fetchNextPage()} />
            </View>
          ) : null
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (board.hasNextPage && !board.isFetchingNextPage && !board.isFetchNextPageError) void board.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={board.isRefetching && !board.isFetchingNextPage}
            onRefresh={() => void board.refetch()}
          />
        }
      />
      <StatusBarCover tone="properties" />
      {answering ? (
        <RespondSheet
          key={answering.id}
          requirementId={answering.id}
          price={priceLine(answering)}
          title={requirementTitle(answering)}
          onClose={() => setAnswering(null)}
          onResponded={({ buyerPhone }) => {
            setAnswering(null);
            setNotice('');
            setAnswered((current) => ({ ...current, [answering.id]: buyerPhone }));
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
  loading: { paddingHorizontal: pageEdge, paddingTop: 24 },
  apart: { marginTop: 16 },
  next: { marginTop: 12 },
  footer: { marginVertical: 16 },
});
