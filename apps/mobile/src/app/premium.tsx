import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TermsAndPrivacy } from '@/features/account/TermsAndPrivacy';
import { FreeDuringLaunch } from '@/features/premium/FreeDuringLaunch';
import { FirstOffer, HeldCard, OfferCard, STORE_NAME, WHO } from '@/features/premium/PlanCards';
import { usePremiumPurchase } from '@/features/premium/PremiumPurchaseProvider';
import { isHeld, useMembership, usePremium, usePremiumAccess } from '@/features/premium/useMembership';
import type { PremiumPlan } from '@/features/premium/purchaseFlow';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const PLANS: readonly PremiumPlan[] = ['viewer', 'owner'];
/** How far the first card reaches up into the header: over an offer, or a plan already held. */
const LIFT = { offer: 52, held: 148 };
const HELD_OVERLAP = 142;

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
        <ScreenHeader tone="properties" leading="back" title="Premium" />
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
  const [first, ...others] = shown;

  if (!first) {
    return (
      <Page>
        <FreeDuringLaunch freeReveals={data.freeMonthlyReveals} />
      </Page>
    );
  }

  const held = memberships[first];
  const isFirstHeld = held !== undefined && isHeld(held);
  // A plan that is running needs nothing done, so the one other plan on sale takes the orange button.
  const isOfferPrimary = isFirstHeld && held.state === 'active' && others.length === 1;
  const members = data.memberMonthlyReveals;
  const gain =
    first === 'owner'
      ? 'People who ask for your number see it without using up their monthly allowance, so more of them get in touch.'
      : members != null
        ? `${members} owner numbers a month, instead of the ${data.freeMonthlyReveals} everyone gets free.`
        : `More owner numbers each month than the ${data.freeMonthlyReveals} everyone gets free.`;

  return (
    <Page>
      {isFirstHeld ? (
        <ScreenHeader tone="properties" leading="back" title="Premium" titleSize="display" overlap={HELD_OVERLAP} />
      ) : (
        <ScreenHeader
          tone="properties"
          leading="back"
          title={`Premium\nfor ${WHO[first]}`}
          titleSize="display"
          subtitle={gain}
          overlap={LIFT.offer}
        />
      )}
      <View style={styles.sides}>
        {isFirstHeld ? (
          <HeldCard plan={first} membership={held} lift={LIFT.held} />
        ) : (
          <FirstOffer plan={first} lift={LIFT.offer} />
        )}
        {others.map((plan) => {
          const membership = memberships[plan];
          return membership && isHeld(membership) ? (
            <View key={plan} style={styles.second}>
              <HeldCard plan={plan} membership={membership} />
            </View>
          ) : (
            <OfferCard key={plan} plan={plan} freeReveals={data.freeMonthlyReveals} isPrimary={isOfferPrimary} />
          );
        })}
        {/* A held plan's card has no room for it: how many numbers the money buys. */}
        <About members={isFirstHeld && first === 'viewer' ? members : null} free={data.freeMonthlyReveals} />
      </View>
    </Page>
  );
}

function About({ members, free }: { members: number | null | undefined; free: number }) {
  const c = useColors();
  const purchase = usePremiumPurchase();
  const isRestoring = purchase.busy === 'restoring';
  return (
    <View>
      {purchase.message ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[textStyles.body, styles.message, { color: c.ink }]}>
          {purchase.message}
        </Text>
      ) : null}
      <View style={styles.about}>
        <SectionTitle title="About payment" variant="heading" />
        <Text style={[textStyles.bodySmall, styles.terms, { color: c.muted }]}>
          {`Payment is charged to your ${STORE_NAME} account. The subscription renews every month until you cancel it in your ${STORE_NAME} subscription settings, at least 24 hours before the renewal date. If you cancel, you keep Premium until the end of the period you paid for.`}
        </Text>
        {members != null ? (
          <Text style={[textStyles.bodySmall, styles.terms, { color: c.muted }]}>
            {`Premium for buyers gives ${members} owner numbers a month, instead of ${free}.`}
          </Text>
        ) : null}
      </View>
      <View style={styles.restore}>
        <Button
          label={isRestoring ? 'Restoring purchases…' : 'Restore purchases'}
          variant="quiet"
          isLoading={isRestoring}
          disabled={!purchase.isReady || purchase.busy !== 'idle'}
          onPress={() => void purchase.restore()}
        />
        <TermsAndPrivacy />
      </View>
    </View>
  );
}

function Loading() {
  return (
    <Page>
      <ScreenHeader tone="properties" leading="back" title="Premium" />
      <View style={styles.loading}>
        <LoadingSkeleton label="Loading Premium" variant="row" count={2} />
      </View>
    </Page>
  );
}

/** A page without a tab bar, its tinted header scrolling with it. */
function Page({ children }: { children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const { isScrolled, scrolling } = useScrolled();
  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: Math.max(32, bottom + 16) }}
        {...scrolling}
      >
        {children}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
  second: { marginTop: 28 },
  message: { marginTop: 24 },
  about: { marginTop: 30 },
  terms: { marginTop: 6 },
  restore: { marginTop: 16, gap: 6 },
});
