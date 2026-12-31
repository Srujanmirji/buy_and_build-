import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { PublicListing, UnavailableListing } from '@buybuild/contracts/types';
import { NewNearYou } from '@/features/home/NewNearYou';
import { useCity } from '@/features/home/useCity';
import { useNewestHomes } from '@/features/home/useNewestHomes';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { createPendingUnblock } from '@/features/reveals/pendingUnblock';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { Photo } from '@/features/ui/Photo';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { UndoBar } from '@/features/ui/UndoBar';
import { API_BASE_URL } from '@/lib/config';
import { imageUri, smallCopy } from '@/lib/images';
import { useReduceMotion } from '@/lib/motion';
import { pageEdge, radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { cardTitle, homeName } from './listingCard';
import { ListingCardSkeleton } from './ListingCardSkeleton';
import { listingPlace, priceParts, unavailableLabel } from './listingDisplay';
import { goneBadge, goneLabel, savedRows, type SavedRow } from './listingPage';
import { ListingRowCard } from './ListingRowCard';
import { NoteCard } from './NoteCard';
import { RefreshError } from './RefreshError';
import { UnsaveContext } from './SaveHeart';
import { useShortlist } from './useShortlist';

/** A home no longer listed, removed with Undo still offered. */
export interface HeldHome {
  /** Its listing code. */
  id: string;
  title: string;
}

interface SavedHomesProps {
  /** The Saved tab keeps it, so its count leaves it out too. */
  held: HeldHome | null;
  /** Must keep its identity, as a state setter does. */
  onHold: (home: HeldHome | null) => void;
}

/** What the list draws: a section's title, or a home. */
type Item = { kind: 'title'; title: string } | SavedRow;

const isLive = (row: SavedRow) => row.kind === 'live' && row.listing.isAvailable;
const keyOf = (row: Item) =>
  row.kind === 'title'
    ? row.title
    : row.kind === 'live'
      ? row.listing.listingCode
      : `gone-${row.stub.listingCode}`;

/**
 * Saved homes: the shortlist, newest saved first. A home that was sold, rented
 * or taken down stays, under its own title, so the buyer sees what happened.
 *
 * Removing one shows Undo, naming the home (HIG: help people predict what
 * Undo does). The bar stays until Undo, the next removal or leaving this list:
 * no timer, so nobody using a screen reader loses it before reaching it.
 * Undo saves it again, and the list scrolls to the top where it returns.
 *
 * The server will not save a home that is no longer listed, so removing one of
 * those is held on the phone, as a saved search is, and Undo is not sending it.
 */
export function SavedHomes({ held, onHold }: SavedHomesProps) {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const isReduced = useReduceMotion();
  const { query, setSaved, removeGone, removingGone, error, clearError } = useShortlist();
  const [removed, setRemoved] = useState<PublicListing | null>(null);
  // The tab stays mounted behind the others, so leaving it has to be heard.
  const [queue] = useState(() =>
    createPendingUnblock<HeldHome>((home) => removeGone(home.id), onHold),
  );
  useFocusEffect(
    useCallback(
      () => () => {
        setRemoved(null);
        queue.flush();
      },
      [queue],
    ),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') queue.flush();
    });
    return () => subscription.remove();
  }, [queue]);
  const list = useRef<FlatList<Item>>(null);
  // One clock per render, so every card agrees.
  const now = new Date();
  const saved = savedRows(query.data, held?.id, removingGone);
  const live = saved.filter(isLive);
  const gone = saved.filter((row) => !isLive(row));
  const rows: Item[] = [
    ...(live.length > 0
      ? [{ kind: 'title' as const, title: `${live.length} you can visit` }, ...live]
      : []),
    ...(gone.length > 0 ? [{ kind: 'title' as const, title: 'Not available now' }, ...gone] : []),
  ];
  const refresh = <PullToRefresh onRefresh={() => query.refetch()} />;

  // One Undo at a time, for the last home removed.
  const remove = (listing: PublicListing) => {
    clearError();
    queue.flush();
    setSaved(listing, false);
    setRemoved(listing);
  };

  const removeUnlisted = ({ listingCode, title }: UnavailableListing) => {
    clearError();
    setRemoved(null);
    queue.start({ id: listingCode, title });
  };

  const undo = () => {
    if (!removed) return;
    setSaved(removed, true);
    setRemoved(null);
    list.current?.scrollToOffset({ offset: 0, animated: !isReduced });
  };

  const renderRow = ({ item: row, index }: { item: Item; index: number }) => {
    if (row.kind === 'title') {
      return (
        <View style={index > 0 && styles.laterTitle}>
          <SectionTitle title={row.title} />
        </View>
      );
    }
    if (row.kind === 'gone') {
      const { stub } = row;
      return (
        <GoneCard
          status={goneBadge(stub)}
          name={stub.title}
          place={`${stub.localityPublic}, ${stub.city}`}
          label={goneLabel(stub)}
          onOpen={() => router.push(`/properties/${stub.listingCode}`)}
          onRemove={() => removeUnlisted(stub)}
        />
      );
    }
    const { listing } = row;
    if (listing.isAvailable) return <ListingRowCard listing={listing} now={now} />;
    // Sold or rented out: it has no page to open any more.
    const status = unavailableLabel(listing);
    const name = homeName(listing);
    const place = listingPlace(listing);
    const { amount, per } = priceParts(listing);
    return (
      <GoneCard
        status={status}
        name={name}
        place={place}
        price={amount}
        priceUnit={per}
        photo={smallCopy(imageUri(listing.coverImageUrl, API_BASE_URL))}
        label={`${status}. ${[amount, per].filter(Boolean).join(' ')}, ${name}, ${place}`}
        onRemove={() => remove(listing)}
      />
    );
  };

  return (
    <UnsaveContext value={remove}>
      <View style={styles.notices}>
        {removed && error?.code !== removed.listingCode ? (
          <View style={styles.undo}>
            <UndoBar
              key={removed.listingCode}
              message={`Removed ${cardTitle(removed)}`}
              onAction={undo}
            />
          </View>
        ) : held ? (
          <View style={styles.undo}>
            <UndoBar key={held.id} message={`Removed ${held.title}`} onAction={queue.undo} />
          </View>
        ) : null}
        {query.error && query.data ? (
          <RefreshError message={query.error.message} onRetry={() => void query.refetch()} />
        ) : null}
        {error ? (
          <Text
            style={[textStyles.caption, styles.error, { color: c.danger }]}
            accessibilityRole="alert"
          >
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
            <LoadFailed
              error={query.error}
              title="Couldn’t load your saved homes"
              onRetry={() => void query.refetch()}
            />
          ) : (
            <View style={styles.edges}>
              <ListingCardSkeleton label="Loading saved homes" />
            </View>
          )}
        </ScrollView>
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          ref={list}
          style={styles.list}
          contentContainerStyle={[styles.content, { paddingBottom: PAGE_END + tabSpace }]}
          data={rows}
          keyExtractor={keyOf}
          renderItem={renderRow}
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={NoSavedHomes}
          ListFooterComponent={rows.length > 0 ? PostYourNeed : null}
          refreshControl={refresh}
        />
      )}
    </UnsaveContext>
  );
}

interface GoneCardProps {
  /** "No longer listed", "Paused", "Sold", "Rented out". */
  status: string;
  name: string;
  place: string;
  /** Only a sold or rented home still comes with these. */
  price?: string;
  /** "a month", for a rent. */
  priceUnit?: string | null;
  photo?: string | null;
  /** What a screen reader hears for the three lines. */
  label: string;
  /** Left out when there is no page to open. */
  onOpen?: () => void;
  onRemove: () => void;
}

/** A saved home that left the market: kept, so the buyer sees what happened rather than a silent gap. */
function GoneCard({
  status,
  name,
  place,
  price,
  priceUnit,
  photo,
  label,
  onOpen,
  onRemove,
}: GoneCardProps) {
  const c = useColors();
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  return (
    <View style={[styles.gone, isStacked && styles.goneStacked, { backgroundColor: c.page }]}>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'link' : 'text'}
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.goneWords,
          !isStacked && styles.goneBeside,
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.goneIcon, { backgroundColor: c.raised }]}>
          {photo ? (
            <View style={[StyleSheet.absoluteFill, styles.grey]}>
              <Photo source={photo} />
            </View>
          ) : (
            <Icon name="home" size={26} color={c.muted} />
          )}
        </View>
        <View style={styles.fill}>
          <Badge label={status} tone={status === 'Paused' ? 'wait' : 'neutral'} />
          {price ? (
            <Text style={[textStyles.price, styles.name, { color: c.ink }]}>
              {price}
              {priceUnit ? (
                <Text style={[textStyles.note, { color: c.muted }]}> {priceUnit}</Text>
              ) : null}
            </Text>
          ) : null}
          <Text style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>{name}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text>
        </View>
      </Pressable>
      <Button
        label="Remove"
        variant="soft"
        size="small"
        accessibilityLabel={`Remove ${name} from saved`}
        onPress={onRemove}
      />
    </View>
  );
}

/** The other way round: say what is wanted, and owners answer. */
function PostYourNeed() {
  return (
    <View style={styles.foot}>
      <NoteCard
        icon="pencil"
        title="Not found the right one?"
        message="Say what you want once. Owners and agents will write to you."
        action={
          <Button
            label="Post your need"
            size="small"
            onPress={() => router.push('/requirements/form')}
          />
        }
      />
    </View>
  );
}

function NoSavedHomes() {
  const { city, isReady } = useCity();
  // An extra: while it loads, or if it fails, the page does without it.
  const { featured, others } = useNewestHomes(city.name, isReady);
  return (
    <View>
      <HousePanel
        icon="heart"
        title="Nothing saved yet"
        message="Tap the bookmark on any home you like. It waits for you here and on our website."
      >
        <Button label="Browse homes" onPress={() => router.push('/discover')} />
      </HousePanel>
      {featured ? (
        <View style={styles.bleed}>
          <NewNearYou homes={[featured, ...others]} />
        </View>
      ) : null}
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
  laterTitle: { marginTop: 8 },
  bleed: { marginHorizontal: -pageEdge },
  gone: {
    padding: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  // Large text: the name has the width to itself, with Remove under it.
  goneStacked: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  goneBeside: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
  goneWords: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // iPhone has no such filter, and keeps the colour.
  grey: { filter: [{ grayscale: 1 }] },
  goneIcon: {
    width: 72,
    height: 72,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { flex: 1 },
  name: { marginTop: 4 },
  foot: { marginTop: 12 },
  pressed: { opacity: 0.75 },
});
