import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field } from '@/features/estate/post/fields';
import { RefreshError } from '@/features/estate/RefreshError';
import { BoardCard } from '@/features/requirements/BoardCard';
import { NO_BOARD_FILTERS, applyAnswered, hasBoardFilters, type BoardFilters } from '@/features/requirements/board';
import { REQUIREMENT_TYPE_OPTIONS } from '@/features/requirements/requirementForm';
import { INELIGIBLE_STEPS, boardFailure } from '@/features/requirements/requirementState';
import { describeFailure, useBoard } from '@/features/requirements/useRequirements';
import { ApiError } from '@/lib/api';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { textStyles, refreshColors } from '@/lib/theme';

const INTENTS: readonly { id: BoardFilters['intent']; label: string }[] = [
  { id: '', label: 'Buy or rent' },
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
];

/**
 * What buyers and tenants are looking for, for the people who can answer.
 * Who may see it is the API's call (403 REQUIREMENTS_FOR_SELLERS): the screen
 * shows that answer as "not eligible yet" and says what is needed, and
 * authorizes nothing itself.
 */
export default function Board() {
  const c = useColors();
  const { user } = useSession();
  const [filters, setFilters] = useState<BoardFilters>(NO_BOARD_FILTERS);
  const [cityInput, setCityInput] = useState('');
  const [answered, setAnswered] = useState<Record<string, string | null>>({});
  const [notice, setNotice] = useState('');
  const board = useBoard(user?.id ?? null, filters);

  const applyCity = () => setFilters((current) => ({ ...current, city: cityInput.trim() }));
  const clear = () => {
    setCityInput('');
    setFilters(NO_BOARD_FILTERS);
  };

  if (board.error instanceof ApiError) {
    const failure = boardFailure(board.error);
    if (failure.kind === 'ineligible') {
      return (
        <ScrollView contentContainerStyle={styles.state} style={{ backgroundColor: c.page }}>
          <ScreenState
            kind="empty"
            title="Not open to you yet"
            message={`Requirements are for agents, builders and owners with a listing our team has checked. To answer buyers: ${INELIGIBLE_STEPS.join(' ').toLowerCase()} Then this opens up.`}
            action={{ label: 'Post a property', onPress: () => router.push('/sell/property') }}
            secondaryAction={{ label: 'Post what you are looking for', onPress: () => router.push('/requirements/form') }}
          />
        </ScrollView>
      );
    }
  }

  const merged = board.data;
  const items = merged ? applyAnswered(merged.items, answered) : [];

  const empty = () => {
    if (board.isPending) return <LoadingSkeleton label="Loading requirements" variant="row" />;
    if (board.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load requirements"
          message={describeFailure(board.error, 'Could not load requirements.')}
          action={{ label: 'Try again', onPress: () => void board.refetch() }}
        />
      );
    }
    return hasBoardFilters(filters) ? (
      <ScreenState
        kind="empty"
        title="No requirements match"
        message="Try another city or kind of property, or clear the filters."
        action={{ label: 'Clear filters', onPress: clear }}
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
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
      data={items}
      keyExtractor={(requirement) => requirement.id}
      renderItem={({ item }) => (
        <BoardCard
          requirement={item}
          onResponded={(id, buyerPhone) => {
            setNotice('');
            setAnswered((current) => ({ ...current, [id]: buyerPhone }));
          }}
          onStale={(message) => {
            setNotice(message);
            void board.refetch();
          }}
        />
      )}
      ItemSeparatorComponent={Gap}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={[textStyles.subheadline, { color: c.muted }]}>
            You never see who they are. A buyer’s number reaches you only if they chose to share it and you have responded.
          </Text>
          <Field
            label="City"
            isOptional
            value={cityInput}
            onChangeText={setCityInput}
            onSubmitEditing={applyCity}
            onBlur={applyCity}
            returnKeyType="search"
            autoCapitalize="words"
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {INTENTS.map((entry) => (
              <Chip key={entry.id} label={entry.label} isSelected={filters.intent === entry.id} onPress={() => setFilters((current) => ({ ...current, intent: entry.id }))} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="Any kind" isSelected={filters.propertyType === ''} onPress={() => setFilters((current) => ({ ...current, propertyType: '' }))} />
            {REQUIREMENT_TYPE_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                isSelected={filters.propertyType === option.value}
                onPress={() => setFilters((current) => ({ ...current, propertyType: option.value }))}
              />
            ))}
          </ScrollView>
          {notice ? (
            <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
              {notice}
            </Text>
          ) : null}
          {board.error && merged && !board.isFetchNextPageError ? <RefreshError message={describeFailure(board.error, 'Could not refresh.')} onRetry={() => void board.refetch()} /> : null}
        </View>
      }
      ListEmptyComponent={empty}
      ListFooterComponent={
        board.isFetchingNextPage ? (
          <ActivityIndicator color={c.muted} style={styles.footer} accessibilityLabel="Loading more requirements" />
        ) : board.isFetchNextPageError ? (
          <RefreshError message={describeFailure(board.error, 'Could not load more.')} onRetry={() => void board.fetchNextPage()} />
        ) : null
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (board.hasNextPage && !board.isFetchingNextPage && !board.isFetchNextPageError) void board.fetchNextPage();
      }}
      refreshControl={<RefreshControl {...refreshColors} refreshing={board.isRefetching && !board.isFetchingNextPage} onRefresh={() => void board.refetch()} />}
    />
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  state: { flexGrow: 1 },
  header: { marginBottom: 16, gap: 12 },
  chips: { gap: 8 },
  gap: { height: 12 },
  footer: { marginVertical: 16 },
});
