import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { UndoBar } from '@/features/ui/UndoBar';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, radius, refreshColors, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { fullCardWords } from './fullCardWords';
import { cardPrice, cardTitle, homeName } from './listingCard';
import { ListingCardSkeleton } from './ListingCardSkeleton';
import { listingPlace, unavailableLabel } from './listingDisplay';
import { goneBadge, goneLabel, savedRows, type SavedRow } from './listingPage';
import { RefreshError } from './RefreshError';
import { SaveHeart } from './SaveHeart';
import { cardRows, isCramped, type CardRow } from './savedCards';
import { useShortlist } from './useShortlist';

/** The large card, and a two-up card with the grey one beside it, as drawn. */
const LEAD_HEIGHT = 356;
const PAIR_HEIGHT = 268;
/** The cut-out house, 340 wide on the drawn frame. */
const HOUSE_HEIGHT = 188;

const isLive = (row: SavedRow) => row.kind === 'live' && row.listing.isAvailable;
const keyOf = (row: SavedRow) => (row.kind === 'live' ? row.listing.listingCode : `gone-${row.stub.listingCode}`);

/**
 * Saved homes: the shortlist, newest saved first, the newest one large and the
 * rest two up. A home that was sold, rented or taken down stays, on a grey
 * card, so the buyer sees what happened.
 *
 * Removing one shows Undo, naming the home (HIG: help people predict what
 * Undo does). The bar stays until Undo, the next removal or leaving the tab:
 * no timer, so nobody using a screen reader loses it before reaching it.
 * Undo saves it again, and the list scrolls to the top where it returns.
 */
export function SavedHomes() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const { query, setSaved, removeGone, error } = useShortlist();
  const [removed, setRemoved] = useState<PublicListing | null>(null);
  const list = useRef<FlatList<CardRow<SavedRow>>>(null);
  // One clock per render, so every card agrees.
  const now = new Date();
  const saved = savedRows(query.data);
  const newest = saved[0];
  const rows = cardRows(saved, newest !== undefined && isLive(newest), isCramped(width, fontScale));
  const refresh = (
    <RefreshControl {...refreshColors} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
  );

  const remove = (listing: PublicListing) => {
    setSaved(listing, false);
    setRemoved(listing);
  };

  const undo = () => {
    if (!removed) return;
    setSaved(removed, true);
    setRemoved(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const card = (row: SavedRow, size: 'large' | 'small') => {
    if (row.kind === 'gone') {
      const { stub } = row;
      return (
        <GoneCard
          status={goneBadge(stub)}
          name={stub.title}
          place={`${stub.localityPublic}, ${stub.city}`}
          label={goneLabel(stub)}
          onOpen={() => router.push(`/properties/${stub.listingCode}`)}
          onRemove={() => removeGone(stub.listingCode)}
        />
      );
    }
    const { listing } = row;
    if (listing.isAvailable) return <LiveCard listing={listing} size={size} now={now} onUnsave={() => remove(listing)} />;
    // Sold or rented out: it has no page to open any more.
    const status = unavailableLabel(listing);
    const name = homeName(listing);
    const place = listingPlace(listing);
    return <GoneCard status={status} name={name} place={place} label={`${status}. ${name}, ${place}`} onRemove={() => remove(listing)} />;
  };

  const renderRow = ({ item }: { item: CardRow<SavedRow> }) => {
    // A live home left alone has no neighbour to sit beside, so it is drawn large, like the first.
    if (item.shape === 'lead' || (item.shape === 'tail' && isLive(item.items[0]))) return card(item.items[0], 'large');
    return (
      <View style={[styles.pair, item.shape === 'pair' && styles.pairHeight]}>
        {item.items.map((row, at) => (
          <View key={keyOf(row)} style={item.shape === 'pair' && at === 0 ? styles.wide : styles.narrow}>
            {card(row, 'small')}
          </View>
        ))}
      </View>
    );
  };

  return (
    <>
      <View style={styles.notices}>
        {removed ? (
          <View style={styles.undo}>
            <UndoBar key={removed.listingCode} message={`Removed ${cardTitle(removed)}`} onAction={undo} />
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
      {query.data === undefined ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.waiting, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={query.error ? refresh : undefined}
        >
          {query.error ? (
            <LoadFailed error={query.error} title="Couldn’t load your saved homes" onRetry={() => void query.refetch()} />
          ) : (
            <View style={styles.edges}>
              <ListingCardSkeleton label="Loading saved homes" height={LEAD_HEIGHT} />
            </View>
          )}
        </ScrollView>
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          ref={list}
          style={styles.list}
          contentContainerStyle={[styles.content, rows.length === 0 && styles.emptyContent, { paddingBottom: PAGE_END + tabSpace }]}
          data={rows}
          keyExtractor={(item) => item.items.map(keyOf).join('+')}
          renderItem={renderRow}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={NoSavedHomes}
          refreshControl={refresh}
        />
      )}
    </>
  );
}

function LiveCard({ listing, size, now, onUnsave }: { listing: PublicListing; size: 'large' | 'small'; now: Date; onUnsave: () => void }) {
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  // Both sizes say the place, area and readiness on one line, so both ask for the large card's words.
  const { title, place } = fullCardWords(listing, 'possession', 'large', now);
  const { amount, unit } = cardPrice(listing);
  return (
    <PhotoCard
      size={size}
      isLead={size === 'large'}
      height={size === 'large' ? LEAD_HEIGHT : PAIR_HEIGHT}
      photo={photo}
      price={amount}
      priceUnit={unit ?? undefined}
      title={title}
      place={place}
      accessibilityLabel={[unit ? `${amount} ${unit}` : amount, title, place, photo ? null : 'No photo yet'].filter(Boolean).join(', ')}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      corner={<SaveHeart listing={listing} onUnsave={onUnsave} />}
    />
  );
}

interface GoneCardProps {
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
function GoneCard({ status, name, place, label, onOpen, onRemove }: GoneCardProps) {
  const c = useColors();
  return (
    <View style={[styles.gone, { backgroundColor: c.surface }]}>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'link' : 'text'}
        accessibilityLabel={label}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Icon name="home" size={30} color={c.ink} />
        <Text style={[textStyles.heading, styles.status, { color: c.ink }]}>{status}</Text>
        <Text style={[textStyles.noteStrong, styles.name, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text>
      </Pressable>
      <View style={styles.remove}>
        <Button label="Remove" variant="secondary" accessibilityLabel={`Remove ${name} from saved`} onPress={onRemove} />
      </View>
    </View>
  );
}

function NoSavedHomes() {
  const c = useColors();
  return (
    <HousePanel
      tone="properties"
      icon="heart"
      title="No saved homes"
      message="Tap the heart on a home to keep it here. Saved homes are the same on the website."
      art={
        // The house stands on a navy line that runs from wall to wall.
        <View style={styles.art}>
          <CutOut name="houseCut" height={HOUSE_HEIGHT} />
          <View style={[styles.ground, { backgroundColor: c.ink }]} />
        </View>
      }
    >
      <Button label="Browse homes" onPress={() => router.push('/discover')} />
    </HousePanel>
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
  emptyContent: { paddingTop: 24 },
  gap: { height: 12 },
  pair: { flexDirection: 'row', gap: 12 },
  pairHeight: { minHeight: PAIR_HEIGHT * scale },
  wide: { flex: 1.3 },
  narrow: { flex: 1 },
  gone: { flexGrow: 1, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  status: { marginTop: 14 },
  name: { marginTop: 6 },
  remove: { marginTop: 'auto', paddingTop: 16 },
  // Pulled to the panel's walls, and in by the drawn amount from the words above and the button below.
  art: { alignSelf: 'stretch', marginHorizontal: -24, marginTop: -12, marginBottom: -16 },
  ground: { height: 3 },
  pressed: { opacity: 0.75 },
});
