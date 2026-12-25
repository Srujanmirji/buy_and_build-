import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DeleteListingSheet, ListingActionsSheet, type SheetChoice } from './ListingActionsSheet';
import { CompactCard, DraftCard, LargeCard, TakenDownCard } from './MyListingCards';
import {
  AddPhotos,
  lowerFirst,
  manage,
  pageOf,
  statusBadge,
  wordsFor,
  type MyListingRowProps,
} from './myListingParts';
import { OwnPhoto } from './OwnPhoto';
import { cardControls, ownListingCard } from './ownListingCard';
import { useCardActions } from './useCardActions';

/** The first listing on the Sell tab, with its photo large. */
export function MyListingCard(props: MyListingRowProps) {
  const words = wordsFor(props);
  return (
    <PhotoCard
      size="large"
      photo={words.photo}
      price={words.title}
      title={words.line}
      place={[words.status, lowerFirst(words.asked)].filter(Boolean).join(', ')}
      onPress={pageOf(props.listing) ?? manage}
    />
  );
}

/** The other listings on the Sell tab: the photo, or "Add photos", at the side. */
export function MyListingBrief(props: MyListingRowProps) {
  const c = useColors();
  const { listing } = props;
  const words = wordsFor(props);
  const card = ownListingCard(listing);
  const last =
    listing.status === 'draft'
      ? card.note
      : [words.status, lowerFirst(words.asked)].filter(Boolean).join(', ');

  return (
    <View style={[styles.brief, { borderColor: c.line, backgroundColor: c.page }]}>
      {/* Under everything, so the whole card opens and "Add photos" stays its own target. */}
      <Pressable
        onPress={pageOf(listing) ?? manage}
        accessibilityRole="button"
        accessibilityLabel={[words.title, words.line, last].filter(Boolean).join(', ')}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: c.surface }]}
      />
      {card.canAddPhotos ? (
        <AddPhotos listing={listing} name={words.name} style={styles.briefSide} />
      ) : (
        <View style={[styles.briefSide, styles.through]}>
          <OwnPhoto url={words.photo} isThumb />
        </View>
      )}
      <View
        style={[styles.briefWords, styles.through]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={[textStyles.heading, { color: c.ink }]}>{words.title}</Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
        {last ? <Text style={[textStyles.note, { color: c.muted }]}>{last}</Text> : null}
      </View>
    </View>
  );
}

/**
 * One card of My listings, with the one button page 2 draws on it. Manage, or a
 * tap on a card with another button, opens the sheet with everything the API
 * accepts from that state; a taken-down card has its Delete link instead.
 */
export function MyListingRow(props: MyListingRowProps & { isLarge?: boolean }) {
  const { listing } = props;
  const actions = useCardActions(listing);
  const words = wordsFor(props);
  const card = ownListingCard(listing);
  const controls = cardControls(listing);
  const inSheet = actions.sheetListing;
  const sheetWords = wordsFor({ listing: inSheet, askedCount: props.askedCount });
  const sheetCard = ownListingCard(inSheet);
  const Card =
    controls.tap === 'none'
      ? TakenDownCard
      : listing.status === 'draft'
        ? DraftCard
        : props.isLarge
          ? LargeCard
          : CompactCard;
  const choices: SheetChoice[] = [
    ...(sheetCard.primary ? [sheetCard.primary] : []),
    ...(cardControls(inSheet).canView ? (['view'] as const) : []),
    ...sheetCard.menu,
  ];

  return (
    <View>
      <Card listing={listing} words={words} card={card} controls={controls} actions={actions} />
      {actions.blockedSheet}
      <ListingActionsSheet
        listing={inSheet}
        isVisible={actions.isManaging}
        price={sheetWords.title}
        asked={sheetWords.asked}
        photo={sheetWords.photo}
        badge={statusBadge(inSheet.status, sheetWords.status)}
        choices={choices}
        isBusy={actions.isBusy}
        busyChoice={actions.busyChoice}
        error={actions.isDeleting ? undefined : actions.error}
        onChoose={actions.perform}
        onClose={actions.closeSheet}
      />
      <DeleteListingSheet
        listing={listing}
        isVisible={actions.isDeleting}
        photo={words.photo}
        isDeleting={actions.isBusy}
        error={actions.error}
        onDelete={actions.remove}
        onClose={actions.closeDelete}
      />
    </View>
  );
}

const round = { borderRadius: radius.card, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  brief: { ...round, flexDirection: 'row', overflow: 'hidden', borderWidth: 1 },
  briefSide: { width: 124 * scale, minHeight: 116 },
  briefWords: { flex: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  through: { pointerEvents: 'none' },
});
