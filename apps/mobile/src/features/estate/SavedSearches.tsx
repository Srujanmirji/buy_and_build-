import { router } from 'expo-router';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SavedSearch } from '@buybuild/contracts/types';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { dealSearch } from './deals';
import { IconRow } from './IconRow';
import { NoteCard } from './NoteCard';
import { openSearch } from './openSearch';
import { RefreshError } from './RefreshError';
import { searchCardWords } from './savedCards';
import { searchFromWebUrl, searchParam } from './savedSearch';
import { SavedSearchCard } from './SavedSearchCard';
import { PLOT_TYPES, type SearchFilters } from './searchFilters';
import { useSavedSearchActions, useSavedSearches } from './useSavedSearches';

/**
 * Saved searches: Open runs one, Remove stops saving it. Each alerts
 * in the app on new matches, at most once a day; ten at most. The same list as
 * the website's, since it lives on the account.
 */
export function SavedSearches() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const saved = useSavedSearches(userId);
  const { remove } = useSavedSearchActions(userId);
  const rows = saved.data ?? [];
  const refresh = (
    <RefreshControl
      {...refreshColors}
      refreshing={saved.isRefetching}
      onRefresh={() => void saved.refetch()}
    />
  );

  const open = (search: SavedSearch) =>
    // A website URL this app cannot read still opens the plain list.
    router.push(
      searchFromWebUrl(search.url) !== null
        ? { pathname: '/properties', params: { search: searchParam(search.url) } }
        : '/properties',
    );

  return (
    <>
      <View style={styles.notices}>
        {saved.error && saved.data ? (
          <RefreshError message={saved.error.message} onRetry={() => void saved.refetch()} />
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
              onRemove={() => remove.mutate(item.id)}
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
  error: { marginTop: 8 },
  edges: { paddingHorizontal: pageEdge },
  waiting: { flexGrow: 1, paddingTop: 20 },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 20, paddingHorizontal: pageEdge },
  gap: { height: 12 },
  heading: { marginBottom: 10 },
  foot: { marginTop: 12, gap: 16 },
});
