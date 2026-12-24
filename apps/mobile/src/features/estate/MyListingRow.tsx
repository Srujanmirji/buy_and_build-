import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { Button } from '@/features/ui/Button';
import { MediaRow } from '@/features/ui/MediaRow';
import { Photo } from '@/features/ui/Photo';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { listingStatusLabel } from './listingDisplay';
import { askedLabel, listingCaption, ownerStatus, ownListingName, ownListingPrice, reviewNote, type ListingAction } from './myListings';
import { cardActionLabel, ownListingCard, ownListingHref, type CardAction } from './ownListingCard';
import { canPostAgain, postAgainNote } from './post/editFlow';
import { usePostAgain } from './post/usePostAgain';
import { useListingAction } from './useListings';

export interface MyListingRowProps {
  listing: Listing;
  /** From the one counts request; null while it loads or if it failed. */
  askedCount: number | null;
}

/** What each of the three layouts says about a listing, and where tapping it goes. */
function wordsFor({ listing, askedCount }: MyListingRowProps) {
  const isDraft = listing.status === 'draft';
  const status = ownerStatus(listing)?.label ?? listingStatusLabel(listing.status);
  const asked = askedCount === null ? null : askedLabel(askedCount);
  // After the dot it is the middle of a line: "Live · no one has asked yet".
  const after = isDraft ? 'not posted yet' : asked && asked.charAt(0).toLowerCase() + asked.slice(1);
  // A draft may not have a title or a price yet; "on request" would be a claim the poster never made.
  const title = isDraft ? listing.title.trim() || 'Untitled draft' : ownListingPrice(listing);
  const line = isDraft ? 'Carry on where you left it' : ownListingName(listing);
  return {
    title,
    line,
    status,
    after: after ? ` · ${after}` : '',
    /** What the menu and its button call it. */
    name: isDraft ? title : line,
    photo: imageUri(listing.coverImageUrl, API_BASE_URL),
    fallbackIcon: isDraft ? ('pencil' as const) : ('camera' as const),
    isDimmed: listing.status === 'paused',
    ...opens(listing),
  };
}

/**
 * A live, sold or rented listing opens its page; a paused one would 404, so it
 * doesn't open. A draft opens in the posting wizard, to carry on where it was left.
 */
function opens(listing: Listing): { onPress?: () => void; hint?: string } {
  if (listing.status === 'draft') {
    return { onPress: () => router.push(ownListingHref(listing.id, 'draft')), hint: 'Carries on with this draft' };
  }
  if (listing.status === 'published' || listing.status === 'unavailable') {
    return { onPress: () => router.push(`/properties/${listing.listingCode}`), hint: 'Opens the page buyers see' };
  }
  return {};
}

/** The first listing on the Sell tab, with its photo large. */
export function MyListingCard(props: MyListingRowProps) {
  const c = useColors();
  const words = wordsFor(props);
  const body = (
    <>
      <View style={[styles.cardPhoto, words.isDimmed && styles.dimmed]}>
        <Photo source={words.photo} fallbackIcon={words.fallbackIcon} />
      </View>
      <Text style={[textStyles.title, styles.price, { color: c.ink }]}>{words.title}</Text>
      <Text style={[textStyles.heading, styles.home, { color: c.ink }]}>{words.line}</Text>
      <Text style={[textStyles.body, styles.status, { color: c.muted }]}>{`${words.status}${words.after}`}</Text>
    </>
  );
  return words.onPress ? (
    <Pressable
      onPress={words.onPress}
      accessibilityRole="button"
      accessibilityHint={words.hint}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible>{body}</View>
  );
}

/** The other listings on the Sell tab: compact, without a menu. */
export function MyListingBrief(props: MyListingRowProps) {
  const words = wordsFor(props);
  return (
    <MediaRow
      photo={words.photo}
      fallbackIcon={words.fallbackIcon}
      isDimmed={words.isDimmed}
      title={words.title}
      detail={words.line}
      caption={`${words.status}${words.after}`}
      onPress={words.onPress}
      accessibilityHint={words.hint}
    />
  );
}

/**
 * One row of My listings: price, home, status and how many asked, what would
 * make it stronger, and the ⋯ menu with only what the API accepts from there.
 * The team's note on a listing sits under its row.
 */
export function MyListingRow(props: MyListingRowProps) {
  const { listing } = props;
  const c = useColors();
  const action = useListingAction();
  const postAgain = usePostAgain();
  const words = wordsFor(props);
  const note = reviewNote(listing);
  const isPostAgain = canPostAgain(listing.status);

  const run = (chosen: ListingAction) =>
    action.mutate(
      { listingId: listing.id, action: chosen },
      // The server's own words: a 409 says why ("Only a live listing can be paused.").
      { onError: (error) => Alert.alert('That didn’t work', error.message) },
    );

  const confirmDelete = () =>
    Alert.alert(
      `Delete “${listing.title.trim() || words.name}”?`,
      listing.status === 'draft'
        ? 'The draft and its photos are deleted. This can’t be undone.'
        : 'Its photos and everything buyers saved go with it. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => run('delete') },
      ],
    );

  const card = ownListingCard(listing);
  const isBusy = action.isPending || postAgain.isPending;
  const perform = (chosen: CardAction) => {
    if (chosen === 'continue' || chosen === 'edit') return router.push(ownListingHref(listing.id, listing.status));
    if (chosen === 'post_again') return postAgain.mutate(listing);
    if (chosen === 'delete') return confirmDelete();
    run(chosen);
  };
  const menuItems = card.menu.map((each) => ({
    label: cardActionLabel(each, listing.purpose),
    isDestructive: each === 'delete',
    onPress: () => perform(each),
  }));
  const { primary } = card;

  return (
    <View>
      <MediaRow
        size="tall"
        photo={words.photo}
        fallbackIcon={words.fallbackIcon}
        isDimmed={words.isDimmed}
        title={words.title}
        line={words.line}
        detail={
          <>
            <Text style={[textStyles.label, { color: c.ink }]}>{words.status}</Text>
            {words.after}
          </>
        }
        caption={listingCaption(listing) ?? undefined}
        onPress={words.onPress}
        accessibilityHint={words.hint}
        right={
          <ActionMenu
            title={words.name}
            accessibilityLabel={`Actions for ${words.name}`}
            items={menuItems}
            isDisabled={isBusy}
          />
        }
      />
      {card.canAddPhotos ? (
        <TextLink
          label="Add photos"
          accessibilityLabel={`Add photos to ${words.name}`}
          onPress={() => router.push(ownListingHref(listing.id, listing.status, 'photos'))}
        />
      ) : null}
      {primary ? (
        <View style={styles.again}>
          <Button
            label={cardActionLabel(primary, listing.purpose)}
            // Orange only where the listing is about to be, or already is, out of search.
            variant={primary === 'keep_live' || primary === 'renew' ? 'primary' : 'secondary'}
            isLoading={isBusy}
            disabled={isBusy}
            accessibilityHint={words.name}
            onPress={() => perform(primary)}
          />
        </View>
      ) : null}
      {note ? (
        <View style={styles.note}>
          <Text style={[textStyles.label, { color: c.ink }]}>{note.title}</Text>
          <Text style={[textStyles.body, { color: c.ink }]} selectable>
            {note.text}
          </Text>
        </View>
      ) : null}
      {isPostAgain ? (
        <Text style={[textStyles.caption, styles.again, { color: c.muted }]} accessibilityLiveRegion="polite">
          {postAgain.isPending
            ? 'Starting a new listing with these details'
            : `Post again: ${postAgainNote(listing.status)}`}
        </Text>
      ) : null}
      {postAgain.error ? (
        <Text style={[textStyles.body, styles.again, { color: c.danger }]} accessibilityRole="alert">
          {postAgain.error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cardPhoto: { aspectRatio: 372 / 300, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  dimmed: { opacity: 0.45 },
  price: { marginTop: 16 },
  home: { marginTop: 4 },
  status: { marginTop: 2 },
  note: { marginTop: 12, gap: 2 },
  again: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
