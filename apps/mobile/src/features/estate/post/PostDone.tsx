import { useEffect, useRef } from 'react';
import { Stack, router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Listing } from '@buybuild/contracts/types';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';
import { nextActions } from '@buybuild/utils/listing-form/post-health';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, shadows, textStyles } from '@/lib/theme';
import { ownListingName, ownListingPrice } from '../myListings';
import { Picture } from './Picture';
import { StatusPill } from './StatusPill';
import { StrengthCard } from './steps/review/StrengthCard';
import { VideoFailed, type VideoFailedProps } from './VideoFailed';

interface PostDoneProps extends VideoFailedProps {
  listing: Listing;
  /** How strong it is now, with the next things worth adding (photos counted as they went up). */
  health: ListingHealth;
  /** The video did not go up with the listing. */
  isVideoFailed: boolean;
}

/**
 * Posted. An owner's listing is live now and checked after; an agent's or
 * builder's waits for approval, so it says that and offers no page buyers
 * cannot see yet. Under it: a video that did not go up, and what would make
 * the listing stronger.
 */
export function PostDone({ listing, health, isVideoFailed, ...video }: PostDoneProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const isWaiting = listing.status === 'pending_review';
  const title = isWaiting ? 'We are checking your listing' : 'Your listing is live';
  const message = isWaiting
    ? 'Our team checks listings from agents and builders before buyers see them. We will tell you when yours is live.'
    : 'Buyers can find it now. If anything needs changing, you will see a note in your account.';

  // The form's last button is gone, so the screen reader is moved to the result.
  const result = useRef<View>(null);
  useEffect(() => {
    const node = findNodeHandle(result.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  return (
    // The inset sits outside the scroll, so nothing runs under the dark status bar text.
    <View style={[styles.screen, { backgroundColor: c.page, paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: Math.max(32, insets.bottom + 16) }]}
      >
        {/* Read as one: the panel holds only the words and a picture. */}
        <View ref={result} accessible accessibilityRole="header" accessibilityLabel={`${title}. ${message}`}>
          <HousePanel
            tone="properties"
            icon={isWaiting ? 'clock' : 'check'}
            title={title}
            message={message}
            art={
              <View style={styles.art}>
                <Picture name="villaCut" width="100%" />
              </View>
            }
          />
        </View>
        {/* Over the house's corner, as drawn; after it, so it takes the touch. */}
        <View style={styles.close}>
          <RoundIconButton icon="close" label="Close" variant="onPage" onPress={() => router.dismissTo('/sell')} />
        </View>
        <View style={[styles.card, { backgroundColor: c.page }]}>
          {isVideoFailed ? (
            <View style={styles.video}>
              <VideoFailed {...video} />
            </View>
          ) : null}
          <View style={styles.what}>
            <View style={styles.name}>
              <Text style={[textStyles.title, { color: c.ink }]}>{ownListingPrice(listing)}</Text>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>{ownListingName(listing)}</Text>
            </View>
            <StatusPill label={isWaiting ? 'Waiting for approval' : 'Live'} />
          </View>
          <View style={styles.buttons}>
            {isWaiting ? null : <Button label="See your listing" onPress={() => router.dismissTo(`/properties/${listing.listingCode}`)} />}
            <Button
              label={isWaiting ? 'See your listings' : 'Manage your listings'}
              variant={isWaiting ? 'primary' : 'secondary'}
              onPress={() => router.dismissTo('/sell/listings')}
            />
          </View>
        </View>
        <NextSteps listing={listing} health={health} isWaiting={isWaiting} />
      </ScrollView>
    </View>
  );
}

function NextSteps({ listing, health, isWaiting }: { listing: Listing; health: ListingHealth; isWaiting: boolean }) {
  const c = useColors();
  const actions = nextActions(health, listing);
  // While it waits, one thing to do is one line: its heading would only repeat it.
  const isOne = isWaiting && actions.length === 1;
  const line = { borderTopColor: c.line };
  return (
    <View style={styles.next}>
      <SectionTitle title="Next steps" variant="heading" />
      <StrengthCard percent={health.percent}>
        {actions.map((action, index) => (
          <View key={action.text} style={isOne ? undefined : [styles.action, index === 0 && styles.first, line]}>
            {isOne ? null : <Text style={[textStyles.rowTitle, { color: c.ink }]}>{action.label}</Text>}
            <Text style={[textStyles.bodySmall, { color: isOne ? c.muted : c.ink }]}>{action.text}</Text>
          </View>
        ))}
        <View style={[styles.reminder, !isOne && actions.length > 0 && styles.afterList, line]}>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>
            {`Mark it ${listing.purpose === 'rent' ? 'rented' : 'sold'} when it is, so nobody calls about it.`}
          </Text>
        </View>
      </StrengthCard>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: pageEdge, paddingTop: 22 },
  close: { position: 'absolute', top: 8, left: pageEdge },
  // Down to the house's floor and nearly to its walls.
  art: { alignSelf: 'stretch', marginHorizontal: -18, marginBottom: -24 },
  card: { marginTop: -40, marginHorizontal: 8, padding: 16, borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card },
  // The video block stands 4 wider than the card's words on each side.
  video: { marginTop: -4, marginHorizontal: -4, marginBottom: 18 },
  what: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 14 },
  name: { flex: 1, minWidth: 160 },
  buttons: { gap: 10 },
  next: { marginTop: 32, gap: 12 },
  action: { borderTopWidth: 1, paddingTop: 12, marginTop: 12 },
  first: { marginTop: 4 },
  reminder: { borderTopWidth: 1, paddingTop: 14, marginTop: 14 },
  // Under a list, the last row's own 12 comes first.
  afterList: { marginTop: 26 },
});
