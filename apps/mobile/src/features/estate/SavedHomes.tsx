import { useRef, useState, type ReactElement } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing, UnavailableListing } from '@buybuild/contracts/types';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { cardHeadline } from './listingDisplay';
import { goneBadge, goneLabel, savedRows, type SavedRow } from './listingPage';
import { ListingRowCard } from './ListingRowCard';
import { RefreshError } from './RefreshError';
import { useShortlist } from './useShortlist';

/**
 * Saved homes (screen 12): the shortlist, newest saved first. A home that
 * was sold or rented stays, greyed, so the buyer sees what happened.
 *
 * Removing one shows Undo, naming the home (HIG: help people predict what
 * Undo does). The bar stays until Undo, the next removal or leaving the tab:
 * no timer, so nobody using a screen reader loses it before reaching it.
 * Undo saves it again, and the list scrolls to the top where it returns.
 */
export function SavedHomes({ header }: { header: ReactElement }) {
  const c = useColors();
  const { query, setSaved, removeGone, error } = useShortlist();
  const [removed, setRemoved] = useState<PublicListing | null>(null);
  const list = useRef<FlatList<SavedRow>>(null);

  const remove = (listing: PublicListing) => {
    setSaved(listing, false);
    setRemoved(listing);
    AccessibilityInfo.announceForAccessibility(`Removed ${cardHeadline(listing)}. Undo is above the list.`);
  };

  const undo = () => {
    if (!removed) return;
    setSaved(removed, true);
    setRemoved(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const empty = () => {
    if (query.isPending) return <LoadingSkeleton label="Loading saved homes" variant="row" />;
    if (query.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load your saved homes"
          message={query.error.message}
          action={{ label: 'Try again', onPress: () => void query.refetch() }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        title="No saved homes"
        message="Tap the heart on a home to keep it here. Saved homes are the same on the website."
        action={{ label: 'Browse homes', onPress: () => router.push('/properties') }}
      />
    );
  };

  const top = (
    <View style={{ backgroundColor: c.page }}>
      {header}
      {removed ? (
        <View style={[styles.undo, { backgroundColor: c.ink }]} accessibilityLiveRegion="polite">
          <Text style={[textStyles.subheadline, styles.undoText, { color: c.page }]} numberOfLines={2}>
            Removed {cardHeadline(removed)}
          </Text>
          <Pressable
            onPress={undo}
            accessibilityRole="button"
            accessibilityLabel={`Undo removing ${cardHeadline(removed)}`}
            style={styles.undoButton}
          >
            <Text style={[textStyles.headline, { color: c.indicator }]}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
      {query.error && query.data ? (
        <RefreshError message={query.error.message} onRetry={() => void query.refetch()} />
      ) : null}
      {error ? (
        <Text style={[textStyles.footnote, styles.error, { color: c.error }]} accessibilityRole="alert">
          {error.message}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      ref={list}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.list}
      data={savedRows(query.data)}
      keyExtractor={(row) => (row.kind === 'live' ? row.listing.listingCode : `gone-${row.stub.listingCode}`)}
      renderItem={({ item }) =>
        item.kind === 'live' ? (
          <ListingRowCard listing={item.listing} onRemove={() => remove(item.listing)} />
        ) : (
          <GoneRow stub={item.stub} onRemove={() => removeGone(item.stub.listingCode)} />
        )
      }
      ItemSeparatorComponent={Gap}
      // The switch and the Undo bar stay in view while the list scrolls.
      ListHeaderComponent={top}
      stickyHeaderIndices={[0]}
      ListEmptyComponent={empty}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    />
  );
}

/** A saved home that was paused or expired: kept, so the buyer sees what happened rather than a silent gap. */
function GoneRow({ stub, onRemove }: { stub: UnavailableListing; onRemove: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.gone, { borderColor: c.border }]}>
      <Pressable
        onPress={() => router.push(`/properties/${stub.listingCode}`)}
        accessibilityRole="link"
        accessibilityLabel={goneLabel(stub)}
        style={styles.goneBody}
      >
        <Text style={[textStyles.caption, styles.pill, { color: c.ink, backgroundColor: c.surfaceDim }]}>{goneBadge(stub)}</Text>
        <Text style={[textStyles.headline, { color: c.ink }]}>{stub.title}</Text>
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          {stub.localityPublic}, {stub.city}
        </Text>
      </Pressable>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${stub.title} from saved`}
        style={styles.goneRemove}
      >
        <Text style={[textStyles.headline, { color: c.actionText }]}>Remove</Text>
      </Pressable>
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 20 },
  gap: { height: 16 },
  gone: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1, borderRadius: radius.card },
  goneBody: { flex: 1, gap: 4, minHeight: minTouch, justifyContent: 'center' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden' },
  goneRemove: { minHeight: minTouch, minWidth: minTouch, justifyContent: 'center', alignItems: 'center' },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  undoText: { flex: 1, paddingVertical: 10 },
  undoButton: { minHeight: minTouch, minWidth: minTouch, paddingHorizontal: 12, justifyContent: 'center' },
  error: { marginTop: 8 },
});
