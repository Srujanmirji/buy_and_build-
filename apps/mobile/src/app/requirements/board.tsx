import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { BoardCard } from '@/features/requirements/BoardCard';
import { BoardFilterBar } from '@/features/requirements/BoardFilterBar';
import { NO_BOARD_FILTERS, applyAnswered, hasBoardFilters, type BoardFilters } from '@/features/requirements/board';
import { RequirementsPage } from '@/features/requirements/RequirementsPage';
import { INELIGIBLE_STEPS, boardFailure } from '@/features/requirements/requirementState';
import { describeFailure, useBoard } from '@/features/requirements/useRequirements';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const TITLE = 'Buyer requirements';
const PAGE_END = 40;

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
  const board = useBoard(user?.id ?? null, filters);

  if (board.error instanceof ApiError && boardFailure(board.error).kind === 'ineligible') {
    return (
      <RequirementsPage title={TITLE}>
        <ScreenState
          kind="empty"
          title="Not open to you yet"
          message={`Requirements are for agents, builders and owners with a listing our team has checked. To answer buyers: ${INELIGIBLE_STEPS.join(' ').toLowerCase()} Then this opens up.`}
          action={{ label: 'Post a property', onPress: () => router.push('/sell/property') }}
          secondaryAction={{ label: 'Post what you are looking for', onPress: () => router.push('/requirements/form') }}
        />
      </RequirementsPage>
    );
  }

  const merged = board.data;
  const items = merged ? applyAnswered(merged.items, answered) : [];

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
    return hasBoardFilters(filters) ? (
      <ScreenState
        kind="empty"
        title="No requirements match"
        message="Try another city or kind of property, or clear the filters."
        action={{ label: 'Clear filters', onPress: () => setFilters(NO_BOARD_FILTERS) }}
      />
    ) : (
      <ScreenState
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
        data={items}
        keyExtractor={(requirement) => requirement.id}
        renderItem={({ item, index }) => (
          <View style={index === 0 ? styles.first : styles.next}>
            <BoardCard
              requirement={item}
              isFirst={index === 0}
              onResponded={(id, buyerPhone) => {
                setNotice('');
                setAnswered((current) => ({ ...current, [id]: buyerPhone }));
              }}
              onStale={(message) => {
                setNotice(message);
                void board.refetch();
              }}
            />
          </View>
        )}
        ListHeaderComponent={
          <>
            <ScreenHeader leading="back" title={TITLE} subtitle={'What people want to buy or rent.\nYou never see who they are.'} />
            <View style={styles.filters}>
              <BoardFilterBar filters={filters} onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))} />
              {notice ? (
                <Text style={[textStyles.body, styles.notice, { color: c.danger }]} accessibilityRole="alert">
                  {notice}
                </Text>
              ) : null}
              {board.error && merged && !board.isFetchNextPageError ? (
                <RefreshError message={describeFailure(board.error, 'Could not refresh.')} onRetry={() => void board.refetch()} />
              ) : null}
            </View>
          </>
        }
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
      <StatusBarCover />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  edges: { paddingHorizontal: pageEdge },
  filters: { paddingHorizontal: pageEdge, paddingTop: 24 },
  notice: { marginTop: 12 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 44 },
  first: { paddingHorizontal: pageEdge, paddingTop: 44 },
  // "Report or block", which the design does not draw, already fills part of the drawn 48 to 52.
  next: { paddingHorizontal: pageEdge, paddingTop: 24 },
  footer: { marginVertical: 16 },
});
