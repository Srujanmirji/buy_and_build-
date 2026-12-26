import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TermsAndPrivacy } from '@/features/account/TermsAndPrivacy';
import { ColourTop } from '@/features/auth/ColourTop';
import { FreeDuringLaunch } from '@/features/premium/FreeDuringLaunch';
import { NumbersLeft } from '@/features/premium/NumbersLeft';
import { HeldCard, OtherPlan, OWNER_GAIN, PlanChoice, Subscribe, usePriceWords } from '@/features/premium/PlanCards';
import { AboutMoney, LastSeen, OnHoldHelp, WhatBuyersGet } from '@/features/premium/PremiumParts';
import { usePremiumPurchase } from '@/features/premium/PremiumPurchaseProvider';
import { isHeld, useMembership, usePremium, usePremiumAccess } from '@/features/premium/useMembership';
import type { PremiumPlan } from '@/features/premium/purchaseFlow';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const PLANS: readonly PremiumPlan[] = ['viewer', 'owner'];
/**
 * A link can open /premium from anywhere, so it asks what Account asks before
 * showing the row: at launch there is nothing to buy or manage, and it goes home.
 */
export default function PremiumScreen() {
  const { user, isRestoring } = useSession();
  const access = usePremiumAccess(user?.id ?? null);
  if (isRestoring || access.isChecking) return <Loading />;
  return access.isVisible || access.couldNotCheck ? <Premium /> : <Redirect href="/" />;
}

/**
 * Premium, bought in the phone's store (App Review 3.1.1, Play's payments
 * policy): the price and period are the store's own, and nothing here links
 * out to pay. The Account tab only links here while something is on sale or
 * the person already pays.
 */
function Premium() {
  const { user } = useSession();
  const premium = usePremium();
  const purchase = usePremiumPurchase();
  const viewer = useMembership('viewer', user?.id ?? null);
  const owner = useMembership('owner', user?.id ?? null);

  if (premium.isPending) return <Loading />;
  if (premium.isError || !premium.data) {
    const isUnsent = isOffline(premium.error);
    return (
      <Page>
        <ScreenHeader leading="back" title="Premium" />
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
          title={isUnsent ? 'You’re offline' : 'Could not load Premium'}
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void premium.refetch() }}
        />
      </Page>
    );
  }

  const data = premium.data;
  const memberships = { viewer: viewer.data, owner: owner.data };
  const shown = PLANS.filter((plan) => isHeld(memberships[plan]) || purchase.plans.includes(plan));

  if (shown.length === 0) {
    return (
      <Page>
        <FreeDuringLaunch freeReveals={data.freeMonthlyReveals} userId={user?.id ?? null} />
      </Page>
    );
  }

  const free = data.freeMonthlyReveals;
  const held = shown.filter((plan) => isHeld(memberships[plan]));
  if (held.length === 0) return <OnSale plans={shown} free={free} members={data.memberMonthlyReveals} />;

  const isOnHold = held.some((plan) => memberships[plan]?.state === 'on_hold');
  const isBuyer = held.includes('viewer') && memberships.viewer?.isMember === true;
  return (
    <Page>
      <ScreenHeader leading="back" title="Premium" />
      <View style={styles.sides}>
        {held.map((plan) => {
          const membership = memberships[plan];
          return membership ? <HeldCard key={plan} plan={plan} membership={membership} /> : null;
        })}
        {isOnHold ? (
          <OnHoldHelp
            free={free}
            isChecking={viewer.isFetching || owner.isFetching}
            onCheck={() => {
              void viewer.refetch();
              void owner.refetch();
            }}
          />
        ) : null}
        {isBuyer ? (
          <>
            <NumbersLeft userId={user?.id ?? null} />
            <LastSeen userId={user?.id ?? null} />
          </>
        ) : null}
        {shown
          .filter((plan) => !held.includes(plan))
          .map((plan) => (
            <OtherPlan key={plan} plan={plan} freeReveals={free} />
          ))}
        <StoreMessage />
        <AboutMoney />
        <Restore />
      </View>
    </Page>
  );
}

/** Nothing held yet: the plans on sale, what they give, and one pinned button to buy the chosen one. */
function OnSale({ plans, free, members }: { plans: readonly PremiumPlan[]; free: number; members: number | undefined }) {
  const c = useColors();
  const [picked, setPicked] = useState<PremiumPlan | null>(null);
  const chosen = picked && plans.includes(picked) ? picked : (plans[0] ?? 'viewer');
  const price = usePriceWords(chosen);
  const lines = {
    viewer: members ? `Call ${members} owners a month, not ${free}` : `More owner numbers each month than the ${free} everyone gets free`,
    owner: OWNER_GAIN,
  };
  return (
    <Page
      footer={
        <StickyAction price={price} note="Renews every month">
          <View style={styles.buy}>
            <StoreMessage />
            <Subscribe plan={chosen} />
          </View>
        </StickyAction>
      }
    >
      <ColourTop
        leading="back"
        title="Premium"
        message={plans.includes('viewer') ? `For when ${free} owner numbers a month are not enough.` : 'For owners who want more calls.'}
        right={
          <View style={styles.star}>
            <Icon name="star" size={56} color={c.onAction} />
          </View>
        }
      />
      <View style={styles.sides}>
        <View accessibilityRole={plans.length > 1 ? 'radiogroup' : undefined}>
          {plans.map((plan) => (
            <PlanChoice
              key={plan}
              plan={plan}
              line={lines[plan]}
              isChosen={plan === chosen}
              onChoose={plans.length > 1 ? () => setPicked(plan) : undefined}
            />
          ))}
        </View>
        {plans.includes('viewer') ? <WhatBuyersGet free={free} members={members} /> : null}
        <AboutMoney />
        <Restore />
      </View>
    </Page>
  );
}

/** What the store last said: a refusal, a failure, or that it is waiting. */
function StoreMessage() {
  const c = useColors();
  const { message } = usePremiumPurchase();
  return message ? (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[textStyles.body, styles.said, { color: c.ink }]}>
      {message}
    </Text>
  ) : null;
}

/** The way back to a plan bought before, and the terms. */
function Restore() {
  const c = useColors();
  const purchase = usePremiumPurchase();
  const isRestoring = purchase.busy === 'restoring';
  return (
    <View style={styles.restore}>
      <TextLink
        // Apple's own word for it; on Android it is said plainly.
        label={isRestoring ? 'Restoring purchases…' : process.env.EXPO_OS === 'ios' ? 'Restore purchases' : 'I have already paid'}
        accessibilityLabel={isRestoring ? 'Restoring purchases…' : 'Restore purchases'}
        isDisabled={!purchase.isReady || purchase.busy !== 'idle'}
        onPress={() => void purchase.restore()}
      />
      <Text style={[textStyles.note, styles.message, { color: c.muted }]}>Brings back Premium you bought on another phone.</Text>
      <TermsAndPrivacy />
    </View>
  );
}

function Loading() {
  return (
    <Page>
      <ScreenHeader leading="back" title="Premium" />
      <View style={styles.loading}>
        <LoadingSkeleton label="Loading Premium" variant="row" count={2} />
      </View>
    </Page>
  );
}

/** A page without a tab bar, its tinted header scrolling with it. */
function Page({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const { isScrolled, scrolling } = useScrolled();
  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: footer ? 24 : Math.max(32, bottom + 16) }}
        {...scrolling}
      >
        {children}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
  star: { paddingHorizontal: 12 },
  restore: { marginTop: 12, alignItems: 'center' },
  buy: { gap: 8 },
  said: { marginTop: 12 },
  message: { textAlign: 'center' },
});
