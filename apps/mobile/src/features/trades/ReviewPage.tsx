import { useState } from 'react';
import { router } from 'expo-router';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OwnProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { businessStatus } from './myBusinesses';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { backToBusiness } from './OwnedBusiness';
import { providerPlace } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';
import { useBusinessAction } from './useProviders';
import { useTitleFits } from './useTitleFits';

const LIFT = 70;

/** A business our team paused: what they said, and sending it back to them. */
export function ReviewPage({ business }: { business: OwnProvider }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const change = useBusinessAction();
  const gate = useBlockedGate();
  const [error, setError] = useState('');
  const isPaused = business.status === 'paused';
  const isWaiting = business.status === 'pending_review';
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const name = business.businessName;
  const title = isPaused ? `${name} is paused` : isWaiting ? `${name} is under review` : name;
  const picture = tradePicture(business.category);
  const { width } = useWindowDimensions();
  // `ScreenHeader` gives words beside a picture 54% of the width between the margins.
  const column = (width - 2 * pageEdge - insets.left - insets.right) * 0.54;
  // A long word in the name, or enlarged text, leaves the picture out.
  const { fits, probe } = useTitleFits(title, column, textStyles.pageTitle, displayMaxScale);

  const send = () => {
    if (gate.stop()) return;
    setError('');
    change.mutate(
      { listingCode: business.listingCode, action: 'request_review' },
      {
        onSuccess: () => AccessibilityInfo.announceForAccessibility('Sent for review.'),
        onError: (cause) => {
          setError(cause.message);
          AccessibilityInfo.announceForAccessibility(cause.message);
        },
      },
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 + bottom }}
      >
        {probe}
        <ScreenHeader
          leading="back"
          onLeading={backToBusiness}
          title={title}
          tone="services"
          overlap={LIFT}
          art={
            fits ? (
              <View style={styles.art}>
                <Photo
                  source={picture}
                  crop={tradeCrop(picture, 'own')}
                  fallbackIcon={tradeIcon(business.category)}
                  iconSize={40}
                  emptyColor={c.page}
                />
              </View>
            ) : undefined
          }
        />
        <View style={sides}>
          <OverlapCard lift={LIFT}>
            <View style={styles.card}>
              {isPaused && business.reviewerFeedback ? (
                <View style={[styles.said, { backgroundColor: c.ink }]}>
                  <Text style={[textStyles.note, { color: c.onInk }]}>Our team says</Text>
                  <Text style={[textStyles.titleSmall, { color: c.onInk }]} selectable>
                    {business.reviewerFeedback}
                  </Text>
                </View>
              ) : null}
              {isPaused ? null : (
                <Text style={[textStyles.body, { color: c.ink }]}>
                  {businessStatus(business).note}
                </Text>
              )}
              <View style={styles.area}>
                <Icon name="pin" size={24} color={c.ink} />
                <View style={styles.grow}>
                  <Text style={[textStyles.note, { color: c.muted }]}>Your area now</Text>
                  <Text style={[textStyles.label, { color: c.ink }]}>
                    {[providerPlace(business), business.pincode].filter(Boolean).join(' ')}
                  </Text>
                </View>
              </View>
              {error ? (
                <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
              {isPaused ? (
                <Button label="Send for review" isLoading={change.isPending} onPress={send} />
              ) : null}
              <Button
                label="Edit details"
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/sell/service',
                    params: { code: business.listingCode },
                  })
                }
              />
            </View>
          </OverlapCard>
          {isPaused || isWaiting ? <WhatHappensNext /> : null}
        </View>
      </ScrollView>
      {gate.sheet}
      <StatusBarCover tone="services" />
    </View>
  );
}

function WhatHappensNext() {
  return (
    <View style={styles.next}>
      <SectionTitle title="What happens next" />
      <View>
        <Step
          icon="clock"
          title="Under review"
          words="Our team checks it. It stays hidden from search until they publish it."
          isNext
        />
        <Step icon="search" title="Live again" words="People can find it in search." />
      </View>
    </View>
  );
}

/** `isNext` is the one coming first: filled in, with a line down to the one after. */
function Step({
  icon,
  title,
  words,
  isNext = false,
}: {
  icon: IconName;
  title: string;
  words: string;
  isNext?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.step, isNext && styles.stepSpace]}>
      {isNext ? <View style={[styles.line, { backgroundColor: c.line }]} /> : null}
      <View style={[styles.mark, { backgroundColor: isNext ? c.services : c.servicesPale }]}>
        <Icon name={icon} size={22} color={c.ink} />
      </View>
      <View style={styles.grow}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>{words}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Lifted level with Back, and in line with the page's right margin.
  art: {
    width: 142 * scale,
    height: 172 * scale,
    marginTop: -62,
    marginRight: pageEdge - 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  card: { gap: 8 },
  said: { padding: 16, gap: 2, borderRadius: radius.control, borderCurve: 'continuous' },
  area: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  grow: { flex: 1 },
  next: { marginTop: 32, gap: 16 },
  step: { flexDirection: 'row', gap: 14 },
  stepSpace: { paddingBottom: 20 },
  line: { position: 'absolute', left: 21, top: 44, bottom: 0, width: 2 },
  mark: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
});
