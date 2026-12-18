import { router } from 'expo-router';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { StatusPill } from '@/features/ui/StatusPill';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { listingPrice, listingStatusLabel } from './listingDisplay';
import { actionLabel, askedLabel, expiryNote, listingActions, listingStrength, ownerStatus, reviewNote, type ListingAction } from './myListings';
import { canEdit, canPostAgain, postAgainNote } from './post/editFlow';
import { usePostAgain } from './post/usePostAgain';
import { useListingAction } from './useListings';

const PHOTO_SIZE = 72;

export interface MyListingRowProps {
  listing: Listing;
  /** From the one counts request; null while it loads or if it failed. */
  askedCount: number | null;
  /** My listings (10) has the ⋯ menu; the Sell hub (9) only shows the row. */
  hasMenu?: boolean;
}

/**
 * One of the owner's listings (screens 9 and 10): status, price, how many
 * asked, how complete it is, and the reviewer's note when there is one.
 *
 * A live, sold or rented listing opens its page; a paused one would 404, so
 * it doesn't open, and says it is hidden from buyers. A draft opens in the
 * posting wizard, to carry on where it was left.
 */
export function MyListingRow({ listing, askedCount, hasMenu = false }: MyListingRowProps) {
  const c = useColors();
  const action = useListingAction();
  const postAgain = usePostAgain();
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const status = ownerStatus(listing) ?? { label: listingStatusLabel(listing.status), tone: 'warning' as const };
  const strength = listingStrength(listing);
  const canOpen = listing.status === 'published' || listing.status === 'unavailable';
  const isDraft = listing.status === 'draft';
  // A draft may not have a title or a price yet; "on request" would be a claim the poster never made.
  const title = listing.title.trim() || 'Untitled draft';
  const price = isDraft ? null : listingPrice(listing);
  const expiry = expiryNote(listing);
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
      `Delete “${title}”?`,
      listing.status === 'draft'
        ? 'The draft and its photos are deleted. This can’t be undone.'
        : 'Its photos and everything buyers saved go with it. This can’t be undone.',
      [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run('delete') },
      ],
    );

  const menuItems = [
    // A draft is carried on by tapping its row; a taken-down listing is posted again, not edited.
    ...(canEdit(listing.status)
      ? [{ label: 'Edit listing', isDestructive: false, onPress: () => router.push(`/sell/property?edit=${listing.id}`) }]
      : []),
    ...(isPostAgain ? [{ label: 'Post again', isDestructive: false, onPress: () => postAgain.mutate(listing) }] : []),
    ...listingActions(listing).map((each) => ({
      label: actionLabel(each, listing.purpose),
      isDestructive: each === 'delete',
      onPress: () => (each === 'delete' ? confirmDelete() : run(each)),
    })),
  ];

  const asked = askedCount === null ? null : askedLabel(askedCount);
  const summary = [title, status.label, price, asked, expiry].filter(Boolean).join(', ');
  const postAgainError = postAgain.error ? postAgain.error.message : '';

  const body = (
    <>
      {uri ? (
        <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
      ) : (
        <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
          <Icon name="home" size={22} color={c.muted} />
        </View>
      )}
      <View style={styles.words}>
        <Text style={[textStyles.headline, { color: c.ink }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          {[price, asked].filter(Boolean).join(' · ')}
        </Text>
        <View style={styles.pillRow}>
          <StatusPill label={status.label} tone={status.tone} />
          {listing.status === 'paused' || isDraft ? (
            <Text style={[textStyles.caption, { color: c.muted }]}>{isDraft ? 'Not posted yet' : 'Hidden from buyers'}</Text>
          ) : null}
        </View>
        {expiry ? <Text style={[textStyles.footnote, { color: c.warning }]}>{expiry}</Text> : null}
      </View>
    </>
  );

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
      <View style={styles.top}>
        {canOpen || isDraft ? (
          <Pressable
            // A draft opens in the wizard where it was left; a live one opens as buyers see it.
            onPress={() => router.push(isDraft ? `/sell/property?draft=${listing.id}` : `/properties/${listing.listingCode}`)}
            accessibilityRole="button"
            accessibilityLabel={summary}
            accessibilityHint={isDraft ? 'Carries on with this draft' : 'Opens the page buyers see'}
            style={styles.main}
          >
            {body}
          </Pressable>
        ) : (
          <View style={styles.main} accessible accessibilityLabel={summary}>
            {body}
          </View>
        )}
        {hasMenu ? (
          <ActionMenu
            title={title}
            accessibilityLabel={`Actions for ${title}`}
            items={menuItems}
            isDisabled={action.isPending || postAgain.isPending}
          />
        ) : null}
      </View>

      {strength && strength.tip ? (
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          <Text style={{ color: c.actionText }}>{strength.percent}% complete. </Text>
          {strength.tip}
        </Text>
      ) : null}

      {note ? (
        <View style={[styles.note, { backgroundColor: c.warningPale }]}>
          <Text style={[textStyles.caption, { color: c.warning }]}>{note.title}</Text>
          <Text style={[textStyles.footnote, { color: c.ink }]} selectable>
            {note.text}
          </Text>
        </View>
      ) : null}

      {isPostAgain ? (
        <View style={styles.again}>
          <Button
            label={postAgain.isPending ? 'Starting' : 'Post again with these details'}
            variant="secondary"
            onPress={() => postAgain.mutate(listing)}
            isLoading={postAgain.isPending}
            disabled={postAgain.isPending}
            accessibilityHint={`Starts a new listing from ${title}`}
          />
          <Text style={[textStyles.footnote, { color: c.muted }]}>{postAgainNote(listing.status)}</Text>
          {postAgainError ? (
            <Text style={[textStyles.footnote, { color: c.error }]} accessibilityRole="alert">
              {postAgainError}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', padding: 12, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  main: { flex: 1, flexDirection: 'row', gap: 12 },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: radius.control, borderCurve: 'continuous' },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 4 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  note: { borderRadius: radius.control, padding: 10, gap: 2 },
  again: { gap: 8 },
});
