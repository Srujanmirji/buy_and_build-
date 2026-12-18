import type { RefObject } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';
import { nextActions, notUploaded } from '@buybuild/utils/listing-form/post-health';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { fonts, radius, textStyles } from '@/lib/theme';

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
 * Posted, and what happens next, as the website's after-post screen. An
 * owner's listing is live now and checked after; an agent's or builder's
 * waits for approval, so it says that and offers no page buyers cannot see yet.
 */
export function PostDone({ headingRef, listing, health, isVideoFailed, videoRefusal = null, isRetrying, onRetry }: PostDoneProps) {
  const c = useColors();
  const isWaiting = listing.status === 'pending_review';
  const actions = nextActions(health, listing);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={styles.page}>
      <StatusPill label={isWaiting ? 'Waiting for approval' : 'Live'} tone={isWaiting ? 'warning' : 'success'} />
      <Text ref={headingRef} style={[textStyles.largeTitle, { color: c.ink }]} accessibilityRole="header">
        {isWaiting ? 'Waiting for approval' : 'Your listing is live'}
      </Text>
      <Text style={[textStyles.body, { color: c.ink }]}>
        {isWaiting
          ? `Our team checks listings from agents and builders before buyers see them, usually within a working day. We will tell you when ${listing.title} is live.`
          : `Buyers can find ${listing.title} now. Our team checks new listings after they go live; if anything needs changing, you will see a note in your account.`}
      </Text>

      {isVideoFailed ? (
        <View style={[styles.warning, { backgroundColor: c.warningPale }]}>
          <Text style={[textStyles.subheadline, { color: c.ink }]} accessibilityRole="alert">
            {videoRefusal ?? notUploaded({ photos: 0, floorPlans: 0, media: ['video'] })}
          </Text>
          {videoRefusal ? null : (
            <Button label={isRetrying ? 'Uploading the video' : 'Try again'} variant="secondary" onPress={onRetry} isLoading={isRetrying} disabled={isRetrying} />
          )}
        </View>
      ) : null}

      <View style={styles.buttons}>
        {isWaiting ? null : <Button label="See your listing" onPress={() => router.dismissTo(`/properties/${listing.listingCode}`)} />}
        <Button
          label={isWaiting ? 'See your listings' : 'Manage your listings'}
          variant={isWaiting ? 'primary' : 'secondary'}
          onPress={() => router.dismissTo('/sell/listings')}
        />
      </View>

      <View style={styles.next}>
        <Text style={[textStyles.section, { color: c.ink }]} accessibilityRole="header">
          Next steps
        </Text>
        <View
          style={styles.strength}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Listing strength"
          accessibilityValue={{ min: 0, max: 100, now: health.percent }}
        >
          <Text style={[textStyles.headline, { color: c.ink }]}>Listing strength {health.percent}%</Text>
          <View style={[styles.track, { backgroundColor: c.border }]}>
            <View style={[styles.fill, { width: `${health.percent}%`, backgroundColor: c.action }]} />
          </View>
        </View>
        {actions.map((action) => (
          <Text key={action.label} style={[textStyles.body, { color: c.ink }]}>
            <Text style={styles.label}>{action.label}. </Text>
            {action.text}
          </Text>
        ))}
        <Text style={[textStyles.footnote, { color: c.muted }]}>Mark it rented or sold when it is, so nobody calls about it.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, paddingBottom: 40 },
  warning: { padding: 12, gap: 8, borderRadius: radius.card },
  buttons: { gap: 10 },
  next: { gap: 10, marginTop: 8 },
  strength: { gap: 6 },
  label: { fontFamily: fonts.semibold },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6 },
});
