import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { orderCategories, searchChips } from '@/features/catalogue/categoryList';
import { groupByProduct, mergeOptions } from '@/features/catalogue/grouping';
import { useCategories, useShelf } from '@/features/catalogue/useCatalogue';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { ProductRowsLoading } from '@/features/marketplace/ProductRowsLoading';
import { cardPrice, sellersNote } from '@/features/marketplace/productWords';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { ProductTile } from '@/features/ui/ProductTile';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The server's own limit on search words. */
const MAX_WORDS = 120;

/**
 * Every material that matches, a page at a time. The words and the category
 * are in the route; the words go to the server when the keyboard's search key
 * is pressed, not on each letter.
 */
export default function MaterialSearch() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { pincode } = useLocation();
  const params = useLocalSearchParams<{ q?: string; category?: string; typing?: string }>();
  const q = params.q ?? '';
  const category = params.category || null;
  const shelf = useShelf({ q, category });
  const categories = useCategories();
  const listed = categories.data ?? [];
  const [isPickingPincode, setPickingPincode] = useState(false);

  // The sizes of one product are one row, as on the website.
  const cards = useMemo(() => mergeOptions(groupByProduct(shelf.data ?? [])), [shelf.data]);

  const about = q
    ? q.charAt(0).toUpperCase() + q.slice(1)
    : (orderCategories(listed).find((each) => each.slug === category)?.name ?? 'Materials');

  // Never cancels a refresh in progress, which would leave old prices on screen.
  const loadMore = () => void shelf.fetchNextPage({ cancelRefetch: false });

  const empty = () => {
    if (shelf.isPending) return <ProductRowsLoading label="Loading materials" />;
    return (
      <View style={styles.bleed}>
        {shelf.error ? (
          <LoadProblem error={shelf.error} title="Couldn’t load materials" onRetry={() => void shelf.refetch()} />
        ) : q || category ? (
          <ScreenState
            kind="empty"
            title="Nothing matches"
            message="Try fewer words, or another category."
            action={{ label: 'Show everything', onPress: () => router.setParams({ q: '', category: '' }) }}
          />
        ) : (
          <ScreenState
            kind="empty"
            title="Nothing here yet"
            message="No materials are listed yet. Pull down to check again."
          />
        )}
      </View>
    );
  };

  const footer = () => {
    if (shelf.isFetchingNextPage) {
      return <ActivityIndicator color={c.muted} accessibilityLabel="Loading more materials" />;
    }
    if (shelf.isFetchNextPageError) return <RefreshError message={shelf.error.message} onRetry={loadMore} />;
    // A page can be all sizes of a row already shown. The list then grows by
    // nothing and never asks again by itself, so there is always a button too.
    return shelf.hasNextPage ? <Button label="Show more" variant="secondary" onPress={loadMore} /> : null;
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        data={cards}
        keyExtractor={(card) => card.group.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={shelf.isRefetching && !shelf.isFetchingNextPage}
            onRefresh={() => void shelf.refetch()}
          />
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (shelf.hasNextPage && !shelf.isFetchingNextPage && !shelf.isFetchNextPageError) loadMore();
        }}
        ListHeaderComponentStyle={styles.header}
        ListHeaderComponent={
          <>
            <SearchBar
              q={q}
              autoFocus={params.typing === '1' && q === ''}
              onSearch={(words) => router.setParams({ q: words, typing: '' })}
            />
            <Text style={[textStyles.title, styles.title, { color: c.ink }]} accessibilityRole="header">
              {pincode ? `${about} near ${pincode}` : about}
            </Text>
            {listed.length > 0 ? (
              <View style={styles.chips} role="group" accessibilityLabel="Category">
                <Chip label="All" isSelected={category === null} onPress={() => router.setParams({ category: '' })} />
                {searchChips(listed, category).map((each) => (
                  <Chip
                    key={each.slug}
                    label={each.name}
                    isSelected={category === each.slug}
                    onPress={() => router.setParams({ category: each.slug })}
                  />
                ))}
              </View>
            ) : null}
            {pincode === null ? (
              <View style={styles.pincode}>
                <Text style={[textStyles.body, { color: c.ink }]}>
                  Set your pincode to see the sellers near you and their prices.
                </Text>
                <Button label="Set your pincode" variant="secondary" onPress={() => setPickingPincode(true)} />
              </View>
            ) : null}
            {shelf.isRefetchError && cards.length > 0 ? (
              <RefreshError message={shelf.error.message} onRetry={() => void shelf.refetch()} />
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        renderItem={({ item: card }) => (
          <ProductTile
            layout="row"
            photo={imageUri(card.group.product.imageUrl, ASSET_BASE_URL)}
            name={card.name}
            {...cardPrice(card)}
            // Without a pincode nobody has looked for sellers yet, so none is said to be missing.
            note={pincode === null ? undefined : sellersNote(card.group)}
            onPress={() => router.push(`/material/${card.group.product.skuCode}`)}
          />
        )}
      />
      <StatusBarCover />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </>
  );
}

interface SearchBarProps {
  q: string;
  autoFocus: boolean;
  onSearch: (words: string) => void;
}

function SearchBar({ q, autoFocus, onSearch }: SearchBarProps) {
  const insets = useSafeAreaInsets();
  // The Search tab opens here, so there is nothing to go back to.
  const isTab = (useSegments() as string[]).includes('(find)');
  const [words, setWords] = useState(q);
  // Follows a search changed elsewhere ("Show everything"). Not a key: that would close the keyboard mid-edit.
  const [seen, setSeen] = useState(q);
  if (seen !== q) {
    setSeen(q);
    setWords(q);
  }
  // iPhone already insets the list below the status bar.
  const statusBar = process.env.EXPO_OS === 'ios' ? 0 : insets.top;

  return (
    <View style={[styles.bar, !isTab && styles.besideBack, { paddingTop: statusBar + 4 }]}>
      {isTab ? null : (
        <RoundIconButton
          icon="chevronLeft"
          label="Back"
          variant="plain"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/materials'))}
        />
      )}
      <View style={styles.pill}>
        <SearchPill
          value={words}
          onChangeText={(next) => {
            setWords(next);
            if (next === '' && q !== '') onSearch('');
          }}
          onSubmit={onSearch}
          placeholder="Search materials"
          maxLength={MAX_WORDS}
          autoFocus={autoFocus}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: pageEdge, gap: 24 },
  // The list's own gap makes this 32.
  header: { marginBottom: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  besideBack: { marginLeft: 8 - pageEdge },
  pill: { flex: 1 },
  title: { marginTop: 32 },
  bleed: { marginHorizontal: -pageEdge },
  chips: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pincode: { marginTop: 24, gap: 12 },
});
