import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { AppState, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SavedSearch } from '@buybuild/contracts/types';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { createPendingUnblock } from '@/features/reveals/pendingUnblock';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { UndoBar } from '@/features/ui/UndoBar';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { dealSearch } from './deals';
import { IconRow } from './IconRow';
import { NoteCard } from './NoteCard';
import { openSearch } from './openSearch';
import { RefreshError } from './RefreshError';
import { searchCardWords } from './savedCards';
import { savedUrl, searchFromWebUrl, searchParam } from './savedSearch';
import { SavedSearchCard } from './SavedSearchCard';
import { PLOT_TYPES, type SearchFilters } from './searchFilters';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';

interface SavedSearchesProps {
  /** Removed, with Undo still offered. The Saved tab keeps it, so its count leaves it out too. */
  held: SavedSearch | null;
  /** Must keep its identity, as a state setter does. */
  onHold: (search: SavedSearch | null) => void;
}

/**
 * Saved searches: Open runs one, Remove stops saving it. Each alerts
 * in the app on new matches, at most once a day; ten at most. The same list as
 * the website's, since it lives on the account.
 *
 * Removing one shows Undo. The removal is held on the phone, as an unblock is,
 * because the list does not carry a search's filters to save it again. It is
 * sent on the next removal, on leaving this list or when the app goes to the
 * background.
 */
export function SavedSearches({ held, onHold }: SavedSearchesProps) {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { remove } = useSavedSearchActions(userId);
  // `mutate` keeps its identity, so the queue made on the first render stays good.
  const send = remove.mutate;
  const [queue] = useState(() =>
    createPendingUnblock<SavedSearch>((search) => send(search.id), onHold),
  );
  useFocusEffect(useCallback(() => () => queue.flush(), [queue]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') queue.flush();
    });
    return () => subscription.remove();
  }, [queue]);

  // Off the list while held, and while the server is being told.
  const rows = (saved.data ?? []).filter(
    (search) => search.id !== held?.id && !(remove.isPending && search.id === remove.variables),
  );
  const refresh = <PullToRefresh onRefresh={() => saved.refetch()} />;

  const open = (search: SavedSearch) =>
    // A website URL this app cannot read still opens the plain list.
    router.push(
      searchFromWebUrl(search.url) !== null
        ? {
            pathname: '/properties',
            params: { search: searchParam(savedUrl(search) ?? search.url) },
          }
        : '/properties',
    );

  return (
    <>
      <View style={styles.notices}>
        {saved.error && saved.data ? (
          <RefreshError message={saved.error.message} onRetry={() => void saved.refetch()} />
        ) : null}
        {held ? (
          <View style={styles.undo}>
            <UndoBar
              key={held.id}
              message={`Removed ${searchCardWords(held).heading}`}
              onAction={queue.undo}
            />
          </View>
        ) : null}
        {remove.error ? (
          <Text
            style={[textStyles.caption, styles.error, { color: c.danger }]}
            accessibilityRole="alert"
          >
            {remove.error.message}
          </Text>
        ) : null}
      </View>
      {saved.data === undefined ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.waiting, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={saved.error ? refresh : undefined}
        >
          {saved.error ? (
            <LoadFailed
              error={saved.error}
              title="Couldn’t load your saved searches"
              onRetry={() => void saved.refetch()}
            />
          ) : (
            <View style={styles.edges}>
              <LoadingSkeleton label="Loading saved searches" variant="row" count={2} />
            </View>
          )}
        </ScrollView>
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          style={styles.list}
          contentContainerStyle={[styles.content, { paddingBottom: PAGE_END + tabSpace }]}
          data={rows}
          keyExtractor={(search) => search.id}
          renderItem={({ item }) => (
            <SavedSearchCard
              words={searchCardWords(item)}
              onOpen={() => open(item)}
              onRemove={() => {
                remove.reset();
                queue.start(item);
              }}
              isRemoving={remove.isPending}
            />
          )}
          ListHeaderComponent={rows.length > 0 ? Heading : null}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={NoSavedSearches}
          ListFooterComponent={rows.length > 0 ? Foot : null}
          refreshControl={refresh}
        />
      )}
    </>
  );
}

function Heading() {
  return (
    <View style={styles.heading}>
      <SectionTitle title="Your searches" />
    </View>
  );
}

/** What saving a search does, and the way to another, under the list. */
function Foot() {
  return (
    <View style={styles.foot}>
      <NoteCard
        icon="bell"
        title="We tell you once a day at most"
        message="And only when new listings fit what you saved."
      />
      <Button label="New search" onPress={() => router.push('/properties')} />
    </View>
  );
}

function NoSavedSearches() {
  const { city } = useCity();
  const where = city.name ? ` in ${city.name}` : '';
  const go = (deal: 'buy' | 'rent', patch: Partial<SearchFilters>) => {
    const { purpose, filters } = dealSearch(deal, city.name);
    openSearch(purpose, { ...filters, ...patch });
  };
  return (
    <View>
      <HousePanel
        icon="search"
        title="Let us keep looking for you"
        message="Search for a home, then tap Save search. We tell you when a new one fits."
      >
        <Button label="Search homes" onPress={() => router.push('/properties')} />
      </HousePanel>
      <SectionTitle title="Try one of these" />
      <OverlapCard>
        <IconRow
          icon="home"
          title={`3 BHK flats${where}`}
          note="To buy, ₹50 L to ₹1 Cr"
          onPress={() =>
            go('buy', { propertyTypes: ['apartment'], bedrooms: ['3'], budget: '50l-1cr' })
          }
        />
        <IconRow
          icon="key"
          title={`Flats${where}`}
          note="To rent, ₹10k to ₹25k a month"
          onPress={() => go('rent', { propertyTypes: ['apartment'], budget: '10k-25k' })}
        />
        <IconRow
          icon="area"
          title={`Plots${where}`}
          note="To buy, any size"
          onPress={() => go('buy', { propertyTypes: PLOT_TYPES })}
        />
      </OverlapCard>
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  notices: { paddingHorizontal: pageEdge },
  undo: { marginTop: 12 },
  error: { marginTop: 8 },
  edges: { paddingHorizontal: pageEdge },
  waiting: { flexGrow: 1, paddingTop: 20 },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 20, paddingHorizontal: pageEdge },
  gap: { height: 12 },
  heading: { marginBottom: 10 },
  foot: { marginTop: 12, gap: 16 },
});
