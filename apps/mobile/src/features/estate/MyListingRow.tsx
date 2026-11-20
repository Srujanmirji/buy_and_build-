import { router } from 'expo-router';
import { ActionSheetIOS, Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { StatusPill } from '@/features/ui/StatusPill';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { listingPrice, listingStatusLabel } from './listingDisplay';
import { actionLabel, askedLabel, listingActions, listingStrength, ownerStatus, type ListingAction } from './myListings';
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
 * it doesn't open, and says it is hidden from buyers.
 */
export function MyListingRow({ listing, askedCount, hasMenu = false }: MyListingRowProps) {
  const c = useColors();
  const action = useListingAction();
  const uri = imageUri(listing.coverImageUrl, API_BASE_URL);
  const status = ownerStatus(listing) ?? { label: listingStatusLabel(listing.status), tone: 'warning' as const };
  const strength = listingStrength(listing);
  const canOpen = listing.status === 'published' || listing.status === 'unavailable';
  const price = listingPrice(listing);

  const run = (chosen: ListingAction) =>
    action.mutate(
      { listingId: listing.id, action: chosen },
      // The server's own words: a 409 says why ("Only a live listing can be paused.").
      { onError: (error) => Alert.alert('That didn’t work', error.message) },
    );

  const confirmDelete = () =>
    Alert.alert(`Delete “${listing.title}”?`, 'Its photos and everything buyers saved go with it. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run('delete') },
    ]);

  const openMenu = () => {
    const actions = listingActions(listing.status);
    const labels = [...actions.map((each) => actionLabel(each, listing.purpose)), 'Cancel'];
    const choose = (index: number) => {
      const chosen = actions[index];
      if (chosen === undefined) return;
      if (chosen === 'delete') confirmDelete();
      else run(chosen);
    };
    if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: listing.title,
          options: labels,
          destructiveButtonIndex: actions.indexOf('delete'),
          cancelButtonIndex: labels.length - 1,
        },
        choose,
      );
    } else {
      Alert.alert(
        listing.title,
        undefined,
        labels.map((label, index) => ({
          text: label,
          style: label === 'Cancel' ? 'cancel' : actions[index] === 'delete' ? 'destructive' : 'default',
          onPress: () => choose(index),
        })),
      );
    }
  };

  const asked = askedCount === null ? null : askedLabel(askedCount);
  const summary = [listing.title, status.label, price, asked].filter(Boolean).join(', ');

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
          {listing.title}
        </Text>
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          {[price, asked].filter(Boolean).join(' · ')}
        </Text>
        <View style={styles.pillRow}>
          <StatusPill label={status.label} tone={status.tone} />
          {listing.status === 'paused' ? (
            <Text style={[textStyles.caption, { color: c.muted }]}>Hidden from buyers</Text>
          ) : null}
        </View>
      </View>
    </>
  );

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
      <View style={styles.top}>
        {canOpen ? (
          <Pressable
            onPress={() => router.push(`/properties/${listing.listingCode}`)}
            accessibilityRole="button"
            accessibilityLabel={summary}
            accessibilityHint="Opens the page buyers see"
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
          <Pressable
            onPress={openMenu}
            disabled={action.isPending}
            accessibilityRole="button"
            accessibilityLabel={`Actions for ${listing.title}`}
            accessibilityState={{ disabled: action.isPending, busy: action.isPending }}
            style={({ pressed }) => [styles.more, pressed && { backgroundColor: c.surfaceDim }]}
          >
            <Icon name="more" size={22} color={c.ink} />
          </Pressable>
        ) : null}
      </View>

      {strength && strength.tip ? (
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          <Text style={{ color: c.actionText }}>{strength.percent}% complete. </Text>
          {strength.tip}
        </Text>
      ) : null}

      {listing.reviewerFeedback ? (
        <View style={[styles.note, { backgroundColor: c.warningPale }]}>
          <Text style={[textStyles.caption, { color: c.warning }]}>Reviewer’s note</Text>
          <Text style={[textStyles.footnote, { color: c.ink }]} selectable>
            {listing.reviewerFeedback}
          </Text>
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
  more: {
    minWidth: minTouch,
    minHeight: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  note: { borderRadius: radius.control, padding: 10, gap: 2 },
});
