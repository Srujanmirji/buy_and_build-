import { useEffect, useRef } from 'react';
import { Stack, router } from 'expo-router';
import {
  AccessibilityInfo,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  findNodeHandle,
} from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import type { ListingHealth } from '@buybuild/utils/listing-form/listing-health';
import { nextActions } from '@buybuild/utils/listing-form/post-health';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { ASSET_BASE_URL } from '@/lib/config';
import type { PrivateImage } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { shareMessage } from '../listingPage';
import { ownListingName, ownListingPrice } from '../myListings';
import { ownListingHref } from '../ownListingCard';
import { Block, Section } from './parts';
import { StrengthCard, TipRow, type StrengthTipRow } from './steps/review/StrengthCard';
import { StepRow } from '../SellParts';
import { VideoFailed, type VideoFailedProps } from './VideoFailed';

interface PostDoneProps extends VideoFailedProps {
  listing: Listing;
  /** Its first photo, as the form holds it. */
  cover: PrivateImage | null;
  /** How strong it is now, with the next things worth adding (photos counted as they went up). */
  health: ListingHealth;
  /** The video did not go up with the listing. */
  isVideoFailed: boolean;
}

const toListings = () => router.dismissTo('/sell/listings');

function copyOf(isWaiting: boolean, isVideoFailed: boolean): { title: string; message: string } {
  if (isWaiting) {
    return {
      title: 'We are checking it',
      message:
        'Our team looks at some listings before buyers see them. We will tell you when yours is live.',
    };
  }
  return isVideoFailed
    ? {
        title: 'Live, but without the video',
        message: 'Buyers can find your listing now. Only the video did not go through.',
      }
    : {
        title: 'Your listing is live',
        message:
          'Buyers can find it now. If something needs a change, you will see a note in your account.',
      };
}

/**
 * Posted. An owner's listing is live now and checked after; an agent's or
 * builder's waits for approval, so it says that and offers no page buyers
 * cannot see yet. Under it: a video that did not go up, and what would make
 * the listing stronger.
 */
export function PostDone({ listing, cover, health, isVideoFailed, ...video }: PostDoneProps) {
  const c = useColors();
  const { isScrolled, scrolling } = useScrolled();
  const isWaiting = listing.status === 'pending_review';
  const { title, message } = copyOf(isWaiting, isVideoFailed);

  // The form's last button is gone, so the screen reader is moved to the result.
  const result = useRef<Text>(null);
  useEffect(() => {
    const node = findNodeHandle(result.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        {...scrolling}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
      >
        <ScreenHeader
          isPale={isWaiting}
          leading="close"
          onLeading={() => router.dismissTo('/sell')}
        >
          <View style={styles.result}>
            <View style={[styles.circle, { backgroundColor: c.page }]}>
              <Icon name={isWaiting ? 'clock' : 'check'} size={36} color={c.ink} />
            </View>
            <Text
              ref={result}
              style={[textStyles.display, styles.centre, { color: isWaiting ? c.ink : c.onHeader }]}
              accessibilityRole="header"
              maxFontSizeMultiplier={displayMaxScale}
            >
              {title}
            </Text>
            <Text
              style={[
                textStyles.bodySmall,
                styles.centre,
                { color: isWaiting ? c.ink : c.onHeader },
              ]}
            >
              {message}
            </Text>
          </View>
        </ScreenHeader>
        <View style={styles.cards}>
          {isVideoFailed ? <VideoFailed {...video} /> : null}
          <Summary
            listing={listing}
            cover={cover}
            isWaiting={isWaiting}
            isSmall={isWaiting || isVideoFailed}
          />
          {isVideoFailed ? <IfItFails /> : null}
          {isWaiting ? <WhatHappens /> : null}
          <NextSteps listing={listing} health={health} isWaiting={isWaiting} />
          <View style={styles.another}>
            <TextLink label="Post another property" onPress={() => router.push('/sell/property')} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} isPale={isWaiting} />
      <StickyAction
        secondary={
          isWaiting ? null : <Button label="My listings" variant="secondary" onPress={toListings} />
        }
      >
        {isWaiting ? (
          <Button label="See my listings" onPress={toListings} />
        ) : (
          <Button
            label="See your listing"
            onPress={() => router.dismissTo(`/properties/${listing.listingCode}`)}
          />
        )}
      </StickyAction>
    </View>
  );
}

/** What was posted: its photo, price and name, and whether buyers can see it. */
function Summary({
  listing,
  cover,
  isWaiting,
  isSmall,
}: {
  listing: Listing;
  cover: PrivateImage | null;
  isWaiting: boolean;
  isSmall: boolean;
}) {
  const c = useColors();
  const share = () =>
    void Share.share({ message: shareMessage(listing, ASSET_BASE_URL) }).catch(() => undefined);
  return (
    <Block>
      <View style={isSmall ? styles.small : styles.large}>
        {cover ? (
          <View style={isSmall ? styles.thumb : styles.photo}>
            <Photo source={cover.source} headers={cover.headers} />
          </View>
        ) : null}
        <View style={isWaiting ? styles.whatDown : styles.what}>
          <View style={isWaiting ? null : styles.name}>
            <Text style={[textStyles.price, { color: c.ink }]}>{ownListingPrice(listing)}</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{ownListingName(listing)}</Text>
          </View>
          <Badge tone={isWaiting ? 'wait' : 'good'} label={isWaiting ? 'Waiting' : 'Live'} />
          {isWaiting ? null : (
            <Button label="Share it" size="small" variant="soft" onPress={share} />
          )}
        </View>
      </View>
      {isWaiting ? (
        <Text style={[textStyles.caption, { color: c.muted }]}>Buyers cannot see it yet.</Text>
      ) : null}
    </Block>
  );
}

function WhatHappens() {
  return (
    <Section title="What happens now">
      <Block>
        <StepRow title="You posted it" note="Today" state="done" />
        <StepRow icon="eye" title="We check it" note="Our team looks at it first" state="now" />
        <StepRow
          icon="bell"
          title="We tell you"
          note="When it is live, or what to fix"
          state="later"
        />
      </Block>
    </Section>
  );
}

function IfItFails() {
  return (
    <Section title="If it fails again">
      <Block>
        <TipRow icon="wifi" title="Move to Wi-Fi" detail="Videos are heavy on mobile data" />
        <TipRow icon="video" title="Send a shorter one" detail="Up to 50MB" />
        <TipRow
          icon="clock"
          title="Leave it for later"
          detail="Add it from Edit listing any time"
        />
      </Block>
    </Section>
  );
}

function NextSteps({
  listing,
  health,
  isWaiting,
}: {
  listing: Listing;
  health: ListingHealth;
  isWaiting: boolean;
}) {
  const tips = nextActions(health, listing).map(({ label, text, step }): StrengthTipRow => ({
    icon: label === 'Add photos' ? 'camera' : label === 'Get verified' ? 'shield' : 'pencil',
    // Papers alone do not earn the mark, so the row does not promise it.
    title: label === 'Get verified' ? 'Add your papers' : label,
    detail: text,
    // The review step holds the proof of ownership.
    link: {
      label: 'Add',
      // Two rows can both be "Add details".
      about: label === 'Add details' ? text : undefined,
      onPress: () => router.push(ownListingHref(listing.id, listing.status, step ?? 'review')),
    },
  }));
  return (
    <Section title={isWaiting ? 'While you wait' : 'What to do next'}>
      <StrengthCard percent={health.percent} tips={tips} />
      {isWaiting ? null : (
        <Block>
          <TipRow
            icon="phone"
            title="Watch for calls"
            detail="Each buyer who asks shows in Leads, with their number"
            link={{ label: 'Leads', onPress: () => router.dismissTo('/sell/leads') }}
          />
          <TipRow
            icon="check"
            title={`Mark it ${listing.purpose === 'rent' ? 'rented' : 'sold'} when it is`}
            detail="So nobody calls about it after that"
          />
        </Block>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  result: { alignItems: 'center', gap: 8, paddingBottom: 8 },
  circle: {
    width: 76,
    height: 76,
    marginBottom: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { textAlign: 'center' },
  cards: { paddingHorizontal: pageEdge, paddingTop: 12, gap: 12 },
  large: { gap: 12 },
  small: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: {
    height: 180,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  thumb: {
    width: 84,
    height: 76,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  what: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  whatDown: { flexShrink: 1, gap: 6 },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  another: { alignItems: 'center' },
});
