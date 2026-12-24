import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import type { Membership } from '@buybuild/contracts/types';
import { LEGAL_PAGES, OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { usePremiumPurchase } from '@/features/premium/PremiumPurchaseProvider';
import { isHeld, useMembership, usePremium } from '@/features/premium/useMembership';
import type { PremiumPlan } from '@/features/premium/purchaseFlow';
import { STORE_PLATFORM } from '@/features/premium/store';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { formatShortDate } from '@/lib/dates';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useBottomInset } from '@/lib/useBottomInset';

const STORE_NAME = STORE_PLATFORM === 'ios' ? 'App Store' : 'Google Play';
const PAGE_END = 40;

/**
 * Premium, bought in the phone's store (App Review 3.1.1, Play's payments
 * policy): the price and period are the store's own, and nothing here links
 * out to pay. A plain screen from the app's own parts until the designed one
 * arrives. Dark: the Account tab only links here while something is on sale
 * or the person already pays.
 */
export default function PremiumScreen() {
  const bottomInset = useBottomInset();
  const { user } = useSession();
  const premium = usePremium();
  const purchase = usePremiumPurchase();
  const viewer = useMembership('viewer', user?.id ?? null);
  const owner = useMembership('owner', user?.id ?? null);
  const c = useColors();

  if (premium.isPending) return <LoadingSkeleton label="Loading Premium" variant="row" count={2} />;
  if (premium.isError || !premium.data) {
    return (
      <ScreenState
        kind="error"
        title="Could not load Premium"
        message="Check your connection and try again."
        action={{ label: 'Try again', onPress: () => void premium.refetch() }}
      />
    );
  }

  const data = premium.data;
  const memberships: { plan: PremiumPlan; membership: Membership | undefined }[] = [
    { plan: 'viewer', membership: viewer.data },
    { plan: 'owner', membership: owner.data },
  ];
  const held = memberships.filter(({ membership }) => isHeld(membership));
  const forSale = purchase.plans.filter((plan) => !held.some((entry) => entry.plan === plan));

  if (held.length === 0 && purchase.plans.length === 0) {
    return (
      <ScreenState
        kind="empty"
        title="Free during launch"
        message={`Every account can reveal ${data.freeMonthlyReveals} owner numbers a month, at no charge. Premium is not on sale yet.`}
      />
    );
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.page, { backgroundColor: c.page, paddingBottom: PAGE_END + bottomInset }]}
    >
      <Stack.Screen options={{ title: 'Premium' }} />

      {held.map(({ plan, membership }) => (
        <View
          key={plan}
          style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <Text style={[textStyles.section, { color: c.ink }]}>{planName(plan)}</Text>
          <Text style={[textStyles.body, { color: c.ink }]}>{stateLine(membership)}</Text>
          <Button
            label={`Manage in ${STORE_NAME}`}
            variant="secondary"
            onPress={() => void purchase.manage(plan)}
          />
        </View>
      ))}

      {forSale.map((plan) => {
        const offer = purchase.offerFor(plan);
        return (
          <View
            key={plan}
            style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <Text style={[textStyles.section, { color: c.ink }]}>{planName(plan)}</Text>
            <Text style={[textStyles.body, { color: c.ink }]}>
              {whatYouGet(plan, data.memberMonthlyReveals ?? null, data.freeMonthlyReveals)}
            </Text>
            {offer ? (
              <Text style={[textStyles.headline, { color: c.ink }]}>
                {offer.displayPrice} a month
              </Text>
            ) : (
              <Text style={[textStyles.footnote, { color: c.muted }]}>
                {purchase.isReady
                  ? `The price is not available from ${STORE_NAME} right now.`
                  : `Connecting to ${STORE_NAME}…`}
              </Text>
            )}
            <Button
              label={offer ? `Subscribe for ${offer.displayPrice} a month` : 'Subscribe'}
              disabled={!offer || purchase.busy !== 'idle'}
              isLoading={purchase.busy === 'buying' || purchase.busy === 'verifying'}
              onPress={() => void purchase.buy(plan)}
            />
          </View>
        );
      })}

      {purchase.message ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[textStyles.subheadline, { color: c.ink }]}
        >
          {purchase.message}
        </Text>
      ) : null}

      <Button
        label="Restore purchases"
        variant="secondary"
        disabled={!purchase.isReady || purchase.busy !== 'idle'}
        isLoading={purchase.busy === 'restoring'}
        onPress={() => void purchase.restore()}
      />

      <Text style={[textStyles.footnote, { color: c.muted }]}>
        {`Payment is charged to your ${STORE_NAME} account. The subscription renews every month until you cancel it in your ${STORE_NAME} subscription settings, at least 24 hours before the renewal date. Cancelling keeps Premium until the end of the period you paid for.`}
      </Text>
      <View style={styles.links}>
        {LEGAL_PAGES.map((page) => (
          <Button
            key={page.path}
            label={`${page.label} · ${OPENS_IN_BROWSER}`}
            variant="secondary"
            onPress={() => openSitePage(page.path)}
          />
        ))}
      </View>
    </ScrollView>
  );
}

function planName(plan: PremiumPlan): string {
  return plan === 'viewer' ? 'Premium for buyers' : 'Premium for owners';
}

function whatYouGet(plan: PremiumPlan, memberReveals: number | null, freeReveals: number): string {
  if (plan === 'owner') {
    return 'People who ask for your number see it without using up their monthly allowance, so more of them get in touch.';
  }
  return memberReveals === null
    ? 'More owner numbers each month than the free allowance.'
    : `${memberReveals} owner numbers a month, instead of the ${freeReveals} everyone gets free.`;
}

function stateLine(membership: Membership | undefined): string {
  if (!membership) return '';
  const renews = formatShortDate(membership.renewsAt);
  const ends = formatShortDate(membership.endsAt);
  if (membership.state === 'active') return renews ? `Active. Renews on ${renews}.` : 'Active.';
  if (membership.state === 'cancelled')
    return ends ? `Cancelled. Premium stays until ${ends}.` : 'Cancelled.';
  if (membership.state === 'on_hold')
    return `Your payment did not go through. Update it in ${STORE_NAME} to keep Premium.`;
  return 'Being set up. This can take a minute.';
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 12 },
  links: { gap: 8 },
});
