import type { RefObject } from 'react';
import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Listing } from '@buybuild/contracts/types';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';
import { nextActions, notUploaded } from '@buybuild/utils/listing-form/post-health';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, heroFades, pageEdge, radius, textStyles } from '@/lib/theme';
import { ownListingName, ownListingPrice } from '../myListings';
import { useMyListings } from '../useListings';

/** From the design's 412 wide frame: the photo is 640 high and the words start 152 above its bottom edge. */
const PHOTO_RATIO = 640 / 412;
const TEXT_RISE = 152;

interface PostDoneProps {
  headingRef: RefObject<Text | null>;
  listing: Listing;
  /** How strong it is now, with the next things worth adding (photos counted as they went up). */
  health: ListingHealth;
  /** The video did not go up with the listing. */
  isVideoFailed: boolean;
  /** Why the video can never go up (storage full, too large); the Try again button is not offered then. */
  videoRefusal?: string | null;
  isRetrying: boolean;
  onRetry: () => void;
}

/**
 * Posted, over the home's own photo. An owner's listing is live now and checked
 * after; an agent's or builder's waits for approval, so it says that and offers
 * no page buyers cannot see yet. Under the drawn page: a video that did not go
 * up, and what would make the listing stronger.
 *
 * Not `PhotoHero`: the wizard moves the screen reader to `headingRef`, which
 * that piece has no place for.
 */
export function PostDone({ headingRef, listing, health, isVideoFailed, videoRefusal = null, isRetrying, onRetry }: PostDoneProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWaiting = listing.status === 'pending_review';
  const actions = nextActions(health, listing);
  // The answer to posting has no cover photo; the owner's list, refreshed by the post, does.
  const { user } = useSession();
  const mine = useMyListings(user?.id ?? null);
  const cover = listing.coverImageUrl ?? mine.data?.find((each) => each.id === listing.id)?.coverImageUrl ?? null;
  const isPhotoPending = cover === null && mine.isFetching;
  const photoHeight = Math.round(width * PHOTO_RATIO);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={{ paddingBottom: Math.max(32, insets.bottom + 16) }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.photo, { height: photoHeight }]}>
        {isPhotoPending ? null : <Photo source={imageUri(cover, API_BASE_URL)} iconSize={40} />}
        <View style={styles.fade} />
      </View>
      <View style={[styles.top, { minHeight: photoHeight - TEXT_RISE, paddingTop: insets.top + 8 }]}>
        <RoundIconButton icon="close" label="Close" onPress={() => router.dismissTo('/sell')} />
      </View>

      <View style={styles.main}>
        <Text
          ref={headingRef}
          style={[textStyles.display, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          {isWaiting ? 'Waiting for approval' : 'Your listing\nis live'}
        </Text>
        <Text style={[textStyles.heading, styles.home, { color: c.ink }]}>
          {`${ownListingName(listing)} · ${ownListingPrice(listing)}`}
        </Text>
        <Text style={[textStyles.body, styles.message, { color: c.inkSoft }]}>
          {isWaiting
            ? 'Our team checks listings from agents and builders before buyers see them, usually within a working day. We will tell you when it is live.'
            : 'Buyers can find it now. If anything needs changing, you will see a note in your account.'}
        </Text>

        <View style={styles.buttons}>
          {isWaiting ? null : <Button label="See your listing" onPress={() => router.dismissTo(`/properties/${listing.listingCode}`)} />}
          <Button
            label={isWaiting ? 'See your listings' : 'Manage your listings'}
            variant={isWaiting ? 'primary' : 'secondary'}
            onPress={() => router.dismissTo('/sell/listings')}
          />
        </View>
        <Text style={[textStyles.caption, styles.reminder, { color: c.muted }]}>
          {`Mark it ${listing.purpose === 'rent' ? 'rented' : 'sold'} when it is, so nobody calls about it.`}
        </Text>

        {isVideoFailed ? (
          <View style={styles.video}>
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {videoRefusal ?? notUploaded({ photos: 0, floorPlans: 0, media: ['video'] })}
            </Text>
            {videoRefusal ? null : (
              <Button label={isRetrying ? 'Uploading the video' : 'Try again'} variant="secondary" onPress={onRetry} isLoading={isRetrying} disabled={isRetrying} />
            )}
          </View>
        ) : null}

        <View style={styles.next}>
          <SectionTitle title="Next steps" />
          <View
            style={styles.strength}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Listing strength"
            accessibilityValue={{ min: 0, max: 100, now: health.percent }}
          >
            <Text style={[textStyles.labelStrong, { color: c.ink }]}>Listing strength {health.percent}%</Text>
            <View style={[styles.track, { backgroundColor: c.raised }]}>
              <View style={[styles.fill, { width: `${health.percent}%`, backgroundColor: c.ink }]} />
            </View>
          </View>
          {actions.map((action) => (
            <View key={action.text}>
              <Text style={[textStyles.labelStrong, { color: c.ink }]}>{action.label}</Text>
              <Text style={[textStyles.body, { color: c.muted }]}>{action.text}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: heroFades.bottom.height,
    experimental_backgroundImage: heroFades.bottom.image,
  },
  top: { paddingHorizontal: pageEdge },
  main: { paddingHorizontal: pageEdge },
  home: { marginTop: 10 },
  message: { marginTop: 6 },
  buttons: { marginTop: 24, gap: 8 },
  reminder: { marginTop: 16, textAlign: 'center' },
  video: { marginTop: 44, gap: 12 },
  next: { marginTop: 48, gap: 20 },
  strength: { gap: 8 },
  track: { height: 4, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 4 },
});
