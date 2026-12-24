import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { TextLink } from '@/features/ui/TextLink';
import { useColors } from '@/lib/useColors';
import { minTouch, pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { cardTitle, homeName } from './listingCard';
import { ListingCardSkeleton } from './ListingCardSkeleton';
import { listingPlace, unavailableLabel } from './listingDisplay';
import { ListingFullCard } from './ListingFullCard';
import { goneBadge, goneLabel, savedRows, type SavedRow } from './listingPage';
import { ListingsMessage, LoadFailed } from './ListingsMessage';
import { RefreshError } from './RefreshError';
import { useShortlist } from './useShortlist';

/** The first saved home's photo is taller than the rest. */
const FIRST_PHOTO_HEIGHT = 440;
const LIST_TOP = 28;
/** 172 under the switch in the design, less the list's own space. */
const MESSAGE_TOP = 172 - LIST_TOP;

/**
 * Saved homes: the shortlist, newest saved first. A home that was sold, rented
 * or taken down stays, in grey words, so the buyer sees what happened.
 *
 * Removing one shows Undo, naming the home (HIG: help people predict what
 * Undo does). The bar stays until Undo, the next removal or leaving the tab:
 * no timer, so nobody using a screen reader loses it before reaching it.
 * Undo saves it again, and the list scrolls to the top where it returns.
 */
export function SavedHomes() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { query, setSaved, removeGone, error } = useShortlist();
  const [removed, setRemoved] = useState<PublicListing | null>(null);
  const list = useRef<FlatList<SavedRow>>(null);
  // One clock per render, so every card agrees.
  const now = new Date();

  const remove = (listing: PublicListing) => {
    setSaved(listing, false);
    setRemoved(listing);
    AccessibilityInfo.announceForAccessibility(`Removed ${cardTitle(listing)}. Undo is above the list.`);
  };

  const undo = () => {
    if (!removed) return;
    setSaved(removed, true);
    setRemoved(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const empty = () => {
    if (query.isPending) return <ListingCardSkeleton label="Loading saved homes" photoHeight={FIRST_PHOTO_HEIGHT} />;
    if (query.error) {
      return (
        <LoadFailed
          top={MESSAGE_TOP}
          error={query.error}
          title="Couldn’t load your saved homes"
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      );
    }
    return (
      <ListingsMessage
        top={MESSAGE_TOP}
        icon="heart"
        title="No saved homes"
        message="Tap the heart on a home to keep it here. Saved homes are the same on the website."
        action={{ label: 'Browse homes', onPress: () => router.push('/discover') }}
      />
    );
  };

  const row = ({ item, index }: { item: SavedRow; index: number }) => {
    if (item.kind === 'gone') {
      const { stub } = item;
      return (
        <GoneRow
          status={goneBadge(stub)}
          name={stub.title}
          place={`${stub.localityPublic}, ${stub.city}`}
          label={goneLabel(stub)}
          onOpen={() => router.push(`/properties/${stub.listingCode}`)}
          onRemove={() => removeGone(stub.listingCode)}
        />
      );
    }
    const { listing } = item;
    // Sold or rented out: it has no page to open any more.
    if (!listing.isAvailable) {
      const status = unavailableLabel(listing);
      const name = homeName(listing);
      const place = listingPlace(listing);
      return (
        <GoneRow
          status={status}
          name={name}
          place={place}
          label={`${status}. ${name}, ${place}`}
          onRemove={() => remove(listing)}
        />
      );
    }
    return (
      <ListingFullCard
        listing={listing}
        now={now}
        detail="possession"
        photoHeight={index === 0 ? FIRST_PHOTO_HEIGHT : undefined}
        onUnsave={() => remove(listing)}
      />
    );
  };

  return (
    <>
      <View style={styles.notices}>
        {removed ? (
          <View style={[styles.undo, { backgroundColor: c.surface }]} accessibilityLiveRegion="polite">
            <Text style={[textStyles.body, styles.undoText, { color: c.ink }]} numberOfLines={2}>
              Removed {cardTitle(removed)}
            </Text>
            <TextLink
              variant="strong"
              label="Undo"
              accessibilityLabel={`Undo removing ${cardTitle(removed)}`}
              onPress={undo}
              isAtEnd
            />
          </View>
        ) : null}
        {query.error && query.data ? (
          <RefreshError message={query.error.message} onRetry={() => void query.refetch()} />
        ) : null}
        {error ? (
          <Text style={[textStyles.caption, styles.error, { color: c.danger }]} accessibilityRole="alert">
            {error.message}
          </Text>
        ) : null}
      </View>
      <FlatList
        keyboardShouldPersistTaps="handled"
        ref={list}
        style={styles.list}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: PAGE_END + tabSpace }]}
        data={savedRows(query.data)}
        keyExtractor={(item) => (item.kind === 'live' ? item.listing.listingCode : `gone-${item.stub.listingCode}`)}
        renderItem={row}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={empty}
        refreshControl={
          <RefreshControl {...refreshColors} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
        }
      />
    </>
  );
}

interface GoneRowProps {
  /** "No longer listed", "Paused", "Sold", "Rented out". */
  status: string;
  name: string;
  place: string;
  /** What a screen reader hears for the three lines. */
  label: string;
  /** Left out when there is no page to open. */
  onOpen?: () => void;
  onRemove: () => void;
}

/** A saved home that left the market: kept, so the buyer sees what happened rather than a silent gap. */
function GoneRow({ status, name, place, label, onOpen, onRemove }: GoneRowProps) {
  const c = useColors();
  return (
    <View style={styles.gone}>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'link' : 'text'}
        accessibilityLabel={label}
        style={({ pressed }) => [styles.goneWords, pressed && styles.pressed]}
      >
        <Text style={[textStyles.body, { color: c.muted }]}>{status}</Text>
        <Text style={[textStyles.heading, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.body, { color: c.muted }]}>{place}</Text>
      </Pressable>
      <TextLink label="Remove" accessibilityLabel={`Remove ${name} from saved`} onPress={onRemove} />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  notices: { paddingHorizontal: pageEdge },
  undo: {
    marginTop: 12,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 20,
    borderRadius: radius.control,
  },
  undoText: { flex: 1, paddingVertical: 8 },
  error: { marginTop: 8 },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingTop: LIST_TOP, paddingHorizontal: pageEdge },
  gap: { height: 44 },
  gone: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  goneWords: { flex: 1, minHeight: minTouch, gap: 2 },
  pressed: { opacity: 0.75 },
});
