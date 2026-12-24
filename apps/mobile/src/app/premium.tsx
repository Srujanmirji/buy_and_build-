import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Membership } from '@buybuild/contracts/types';
import { TermsAndPrivacy } from '@/features/account/TermsAndPrivacy';
import { usePremiumPurchase } from '@/features/premium/PremiumPurchaseProvider';
import { isHeld, useMembership, usePremium, usePremiumAccess } from '@/features/premium/useMembership';
import type { PremiumPlan } from '@/features/premium/purchaseFlow';
import { STORE_PLATFORM } from '@/features/premium/store';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { formatShortDate } from '@/lib/dates';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const STORE_NAME = STORE_PLATFORM === 'ios' ? 'App Store' : 'Google Play';
const PLANS: readonly PremiumPlan[] = ['viewer', 'owner'];

/**
 * A link can open /premium from anywhere, so it asks what Account asks before
 * showing the row: at launch there is nothing to buy or manage, and it goes home.
 */
export default function PremiumScreen() {
  const { user, isRestoring } = useSession();
  const access = usePremiumAccess(user?.id ?? null);
  if (isRestoring || access.isChecking) {
    return (
      <Page>
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading Premium" variant="row" count={2} />
        </View>
      </Page>
    );
  }
  return access.isVisible || access.couldNotCheck ? <Premium /> : <Redirect href="/" />;
}

/**
 * Premium, bought in the phone's store (App Review 3.1.1, Play's payments
 * policy): the price and period are the store's own, and nothing here links
 * out to pay. The Account tab only links here while something is on sale or
 * the person already pays.
 */
function Premium() {
  const { bottom } = useSafeAreaInsets();
  const { user } = useSession();
  const premium = usePremium();
  const purchase = usePremiumPurchase();
  const viewer = useMembership('viewer', user?.id ?? null);
  const owner = useMembership('owner', user?.id ?? null);
  const c = useColors();

  if (premium.isPending) {
    return (
      <Page>
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading Premium" variant="row" count={2} />
        </View>
      </Page>
    );
  }
  if (premium.isError || !premium.data) {
    const isUnsent = isOffline(premium.error);
    return (
      <Page>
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
        <ScreenState
          kind="empty"
          title="Free during launch"
          message={`Every account can reveal ${data.freeMonthlyReveals} owner numbers a month, at no charge. Premium is not on sale yet.`}
        />
      </Page>
    );
  }

  return (
    <Page>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingBottom: Math.max(32, bottom + 16) }]}>
        {shown.map((plan, index) => (
          <Plan
            key={plan}
            plan={plan}
            isFirst={index === 0}
            membership={memberships[plan]}
            freeReveals={data.freeMonthlyReveals}
          />
        ))}

        {purchase.message ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[textStyles.body, styles.message, { color: c.ink }]}
          >
            {purchase.message}
          </Text>
        ) : null}

        <View style={styles.about}>
          <SectionTitle title="About payment" variant="group" />
          <Text style={[textStyles.caption, styles.terms, { color: c.muted }]}>
            {`Payment is charged to your ${STORE_NAME} account. The subscription renews every month until you cancel it in your ${STORE_NAME} subscription settings, at least 24 hours before the renewal date. Cancelling keeps Premium until the end of the period you paid for.`}
          </Text>
          <View style={styles.links}>
            <TextLink
              label={purchase.busy === 'restoring' ? 'Restoring purchases…' : 'Restore purchases'}
              isDisabled={!purchase.isReady || purchase.busy !== 'idle'}
              onPress={() => void purchase.restore()}
            />
            <TermsAndPrivacy />
          </View>
          {/* Not in the design: how many numbers the money buys. */}
          {data.memberMonthlyReveals != null && shown.includes('viewer') ? (
            <Text style={[textStyles.caption, styles.terms, { color: c.muted }]}>
              {`Premium for buyers gives ${data.memberMonthlyReveals} owner numbers a month, instead of ${data.freeMonthlyReveals}.`}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </Page>
  );
}

/** Back, pinned above whatever state the page is in. */
function Page({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader isPinned leading="back" />
      {children}
    </View>
  );
}

/** A plan to buy, or one already held with the way to manage it. The first opens the page in the largest type. */
function Plan({
  plan,
  isFirst,
  membership,
  freeReveals,
}: {
  plan: PremiumPlan;
  isFirst: boolean;
  membership: Membership | undefined;
  freeReveals: number;
}) {
  const c = useColors();
  const purchase = usePremiumPurchase();
  const offer = purchase.offerFor(plan);
  const held = isHeld(membership);
  const who = plan === 'viewer' ? 'buyers' : 'owners';

  return (
    <View style={!isFirst && styles.second}>
      <Text
        style={[isFirst ? textStyles.display : textStyles.title, { color: c.ink }]}
        maxFontSizeMultiplier={isFirst ? displayMaxScale : undefined}
        accessibilityRole="header"
      >
        {isFirst ? `Premium\nfor ${who}` : `Premium for ${who}`}
      </Text>
      <Text style={[textStyles.body, styles.what, { color: c.ink }]}>
        {plan === 'viewer'
          ? `More owner numbers each month\nthan the ${freeReveals} everyone gets free.`
          : 'People who ask for your number see it without using up their monthly allowance, so more of them get in touch.'}
      </Text>

      {held ? (
        <Text style={[textStyles.heading, styles.price, { color: c.ink }]}>{stateLine(membership)}</Text>
      ) : offer ? (
        <Text style={[textStyles.heading, styles.price, { color: c.ink }]}>{`${offer.displayPrice} a month`}</Text>
      ) : (
        <Text style={[textStyles.body, styles.price, { color: c.muted }]}>
          {purchase.isReady ? `The price is not available from ${STORE_NAME} right now.` : `Connecting to ${STORE_NAME}…`}
        </Text>
      )}

      <View style={styles.action}>
        {held ? (
          <Button label={`Manage in ${STORE_NAME}`} variant="secondary" onPress={() => void purchase.manage(plan)} />
        ) : (
          <Button
            label={plan === 'viewer' ? 'Subscribe' : 'Subscribe as an owner'}
            variant={isFirst ? 'primary' : 'secondary'}
            disabled={!offer || purchase.busy !== 'idle'}
            isLoading={purchase.busy === 'buying' || purchase.busy === 'verifying'}
            onPress={() => void purchase.buy(plan)}
          />
        )}
      </View>
      {isFirst && !held ? (
        <Text style={[textStyles.caption, styles.renews, { color: c.muted }]}>Renews every month until you cancel</Text>
      ) : null}
    </View>
  );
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
  fill: { flex: 1 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 12 },
  page: { paddingTop: 12, paddingHorizontal: pageEdge },
  second: { marginTop: 52 },
  what: { marginTop: 12 },
  price: { marginTop: 20 },
  action: { marginTop: 16 },
  renews: { marginTop: 12, textAlign: 'center' },
  message: { marginTop: 24 },
  about: { marginTop: 44 },
  terms: { marginTop: 8 },
  links: { marginTop: 16, alignItems: 'flex-start' },
});
