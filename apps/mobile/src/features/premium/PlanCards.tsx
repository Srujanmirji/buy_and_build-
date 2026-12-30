import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Membership } from '@buybuild/contracts/types';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { formatShortDate } from '@/lib/dates';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { usePremiumPurchase } from './PremiumPurchaseProvider';
import type { PremiumPlan } from './purchaseFlow';
import { STORE_PLATFORM } from './store';

export const STORE_NAME = STORE_PLATFORM === 'ios' ? 'App Store' : 'Google Play';
export const WHO = { viewer: 'buyers', owner: 'owners' } as const;
export const OWNER_GAIN =
  'People who ask for your number see it without using up their monthly allowance, so more of them get in touch.';

const perMonth = (price: string) => `${price} a month`;

/** The store's own price, or why there is none yet. */
function Price({ plan }: { plan: PremiumPlan }) {
  const c = useColors();
  const purchase = usePremiumPurchase();
  const offer = purchase.offerFor(plan);
  if (!offer) {
    return (
      <Text style={[textStyles.body, { color: c.muted }]}>
        {purchase.isReady
          ? `The price is not available from ${STORE_NAME} right now.`
          : `Connecting to ${STORE_NAME}…`}
      </Text>
    );
  }
  return (
    <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
      {offer.displayPrice}
      <Text style={[textStyles.body, { color: c.muted }]}> a month</Text>
    </Text>
  );
}

/** The one button that buys `plan` in the phone's store. */
export function Subscribe({ plan, isSmall = false }: { plan: PremiumPlan; isSmall?: boolean }) {
  const purchase = usePremiumPurchase();
  return (
    <Button
      label={isSmall ? 'Add this' : 'Get Premium'}
      accessibilityLabel={plan === 'viewer' ? 'Subscribe' : 'Subscribe as an owner'}
      variant={isSmall ? 'soft' : 'primary'}
      size={isSmall ? 'pill' : 'regular'}
      disabled={!purchase.offerFor(plan) || purchase.busy !== 'idle'}
      isLoading={purchase.busy === 'buying' || purchase.busy === 'verifying'}
      onPress={() => void purchase.buy(plan)}
    />
  );
}

/** The price beside the pinned button, once the store has said it. */
export function usePriceWords(plan: PremiumPlan): string | undefined {
  const offer = usePremiumPurchase().offerFor(plan);
  return offer && perMonth(offer.displayPrice);
}

/** A plan on sale, chosen or not. With only one on sale there is nothing to choose, so it only tells. */
export function PlanChoice({
  plan,
  line,
  isChosen,
  onChoose,
}: {
  plan: PremiumPlan;
  line: string;
  isChosen: boolean;
  onChoose?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onChoose}
      disabled={!onChoose}
      accessibilityRole={onChoose ? 'radio' : undefined}
      accessibilityState={onChoose ? { checked: isChosen } : undefined}
      style={[
        styles.choice,
        { backgroundColor: c.page, borderColor: isChosen ? c.accent : c.page },
      ]}
    >
      <View style={styles.choiceTop}>
        <View style={styles.fill}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{`For ${WHO[plan]}`}</Text>
          <Text style={[textStyles.body, { color: c.muted }]}>{line}</Text>
        </View>
        {onChoose ? (
          <View style={[styles.ring, { borderColor: c.ink }]}>
            {isChosen ? <View style={[styles.dot, { backgroundColor: c.ink }]} /> : null}
          </View>
        ) : null}
      </View>
      <Price plan={plan} />
    </Pressable>
  );
}

/** The other plan, for someone who already has one. */
export function OtherPlan({ plan, freeReveals }: { plan: PremiumPlan; freeReveals: number }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <SectionTitle title={plan === 'owner' ? 'Do you also sell?' : 'Do you also buy?'} />
      <View style={[styles.other, { backgroundColor: c.page }]}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{`Premium for ${WHO[plan]}`}</Text>
        <Text style={[textStyles.body, { color: c.muted }]}>
          {plan === 'owner'
            ? OWNER_GAIN
            : `More owner numbers each month than the ${freeReveals} everyone gets free.`}
        </Text>
        <View style={styles.buy}>
          <View style={styles.fill}>
            <Price plan={plan} />
          </View>
          <Subscribe plan={plan} isSmall />
        </View>
        <Text style={[textStyles.note, { color: c.muted }]}>
          Renews every month until you cancel
        </Text>
      </View>
    </View>
  );
}

/** What the dark card says for each state of a plan already paid for. */
function heldWords({ state, renewsAt, endsAt }: Membership) {
  const renews = formatShortDate(renewsAt);
  const ends = formatShortDate(endsAt);
  if (state === 'active')
    return {
      badge: 'Active',
      lead: renews ? 'Renews on' : '',
      big: renews ?? 'Premium is on',
      after: '',
    };
  if (state === 'cancelled')
    return {
      badge: 'Cancelled',
      lead: ends ? 'Premium stays until' : '',
      big: ends ?? 'Premium is cancelled',
      after: '',
    };
  if (state === 'on_hold') {
    return {
      badge: 'On hold',
      lead: '',
      big: 'Your payment did not go through',
      after: `Update it in ${STORE_NAME} to keep Premium.`,
    };
  }
  return { badge: 'Setting up', lead: '', big: 'Being set up', after: 'This can take a minute.' };
}

/** A plan already held, on dark, with the way to manage it in the store. */
export function HeldCard({ plan, membership }: { plan: PremiumPlan; membership: Membership }) {
  const c = useColors();
  const purchase = usePremiumPurchase();
  const price = usePriceWords(plan);
  const { badge, lead, big, after } = heldWords(membership);
  const isOnHold = membership.state === 'on_hold';
  return (
    <View style={[styles.held, { backgroundColor: c.board }]}>
      <View style={styles.choiceTop}>
        <Text
          style={[textStyles.heading, styles.fill, { color: c.onBoard }]}
          accessibilityRole="header"
        >
          {`Premium for ${WHO[plan]}`}
        </Text>
        <Badge
          label={badge}
          tone={
            membership.state === 'active'
              ? 'good'
              : membership.state === 'on_hold'
                ? 'wait'
                : 'tint'
          }
        />
      </View>
      <View accessible style={styles.heldWords}>
        {lead ? <Text style={[textStyles.body, { color: c.onBoard }]}>{lead}</Text> : null}
        <Text
          style={[textStyles.display, { color: c.onBoard }]}
          maxFontSizeMultiplier={displayMaxScale}
        >
          {big}
        </Text>
        {membership.state === 'active' && price ? (
          <Text
            style={[textStyles.body, { color: c.onBoard }]}
          >{`${price}, through ${STORE_NAME}`}</Text>
        ) : null}
        {after ? <Text style={[textStyles.body, { color: c.onBoard }]}>{after}</Text> : null}
      </View>
      <Button
        label={isOnHold ? 'Fix payment' : 'Manage plan'}
        accessibilityLabel={`Manage in ${STORE_NAME}`}
        variant={isOnHold ? 'primary' : 'soft'}
        onPress={() => void purchase.manage(plan)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  section: { marginTop: 20, gap: 10 },
  choice: {
    marginTop: 12,
    padding: 14,
    gap: 10,
    borderWidth: 2,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  choiceTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ring: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: radius.pill },
  other: { padding: 14, gap: 4, borderRadius: radius.card, borderCurve: 'continuous' },
  buy: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  held: { marginTop: 12, padding: 18, borderRadius: radius.bar, borderCurve: 'continuous' },
  heldWords: { marginTop: 24, marginBottom: 18, gap: 4 },
});
