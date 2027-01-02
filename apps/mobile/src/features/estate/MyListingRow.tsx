import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { Button } from '@/features/ui/Button';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DeleteListingSheet, ListingActionsSheet, type SheetChoice } from './ListingActionsSheet';
import { CompactCard, LargeCard, TakenDownCard } from './MyListingCards';
import { statusBadge, wordsFor, type MyListingRowProps } from './myListingParts';
import { OwnPhoto } from './OwnPhoto';
import { cardActionLabel, cardControls, ownListingCard, shownVerified } from './ownListingCard';
import { Block } from './post/parts';
import { useCardActions } from './useCardActions';

/**
 * One card of My listings, with the one button page 2 draws on it. Manage, or a
 * tap on a card with another button, opens the sheet with everything the API
 * accepts from that state; a taken-down card has its Delete link instead.
 */
export function MyListingRow(props: MyListingRowProps & { isLarge?: boolean }) {
  const { listing } = props;
  const actions = useCardActions(listing);
  const words = wordsFor(props);
  const { user } = useSession();
  const application = useMyAgentApplication(user?.id ?? null);
  const card = ownListingCard(listing);
  const verified = shownVerified(card.verified, application.data, user?.role);
  const controls = cardControls(listing);
  const inSheet = actions.sheetListing;
  const sheetWords = wordsFor({ listing: inSheet, askedCount: props.askedCount });
  const sheetCard = ownListingCard(inSheet);
  const Card = controls.tap === 'none' ? TakenDownCard : props.isLarge ? LargeCard : CompactCard;
  const choices: SheetChoice[] = [
    ...(sheetCard.primary ? [sheetCard.primary] : []),
    ...(cardControls(inSheet).canView ? (['view'] as const) : []),
    ...(sheetWords.hasAsked ? (['leads'] as const) : []),
    ...sheetCard.menu,
  ];

  return (
    <View>
      <Card
        listing={listing}
        words={words}
        card={{ ...card, verified }}
        controls={controls}
        actions={actions}
      />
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
        price={words.title}
        isBusy={actions.isBusy}
        busyChoice={actions.busyChoice}
        error={actions.error}
        onPause={card.menu.includes('pause') ? () => actions.perform('pause') : undefined}
        onDelete={actions.remove}
        onClose={actions.closeDelete}
      />
    </View>
  );
}

/** Live ones, each with the way to say it is rented or sold. */
export function MarkClosed({ listings }: { listings: readonly Listing[] }) {
  return (
    <Block>
      {listings.map((listing) => (
        <MarkClosedRow key={listing.id} listing={listing} />
      ))}
    </Block>
  );
}

function MarkClosedRow({ listing }: { listing: Listing }) {
  const c = useColors();
  // Room for a place's name in one piece; short of that the button goes under it.
  const wordsRoom = 100 * useWindowDimensions().fontScale;
  const actions = useCardActions(listing);
  const words = wordsFor({ listing, askedCount: null });
  const label = cardActionLabel('mark_unavailable', listing.purpose);
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.thumb}>
          <OwnPhoto url={words.photo} isThumb />
        </View>
        <View style={[styles.words, { flexBasis: wordsRoom }]}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{words.line}</Text>
          <Text style={[textStyles.caption, { color: c.muted }]}>{words.title}</Text>
        </View>
        <Button
          label={label}
          size="small"
          variant="soft"
          accessibilityLabel={`${label}, ${words.name}`}
          isLoading={actions.isBusy}
          onPress={() => actions.perform('mark_unavailable')}
        />
      </View>
      {actions.error ? (
        <Text style={[textStyles.caption, { color: c.danger }]} accessibilityRole="alert">
          {actions.error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flexGrow: 1, flexShrink: 1 },
});
