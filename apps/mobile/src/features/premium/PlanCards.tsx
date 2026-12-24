import { StyleSheet, Text, View } from 'react-native';
import type { Membership } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { formatShortDate } from '@/lib/dates';
import { displayMaxScale, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { usePremiumPurchase } from './PremiumPurchaseProvider';
import type { PremiumPlan } from './purchaseFlow';
import { STORE_PLATFORM } from './store';

export const STORE_NAME = STORE_PLATFORM === 'ios' ? 'App Store' : 'Google Play';
export const WHO = { viewer: 'buyers', owner: 'owners' } as const;
const OWNER_GAIN =
  'People who ask for your number see it without using up their monthly allowance, so more of them get in touch.';

/** The store's own price, or why there is none yet. */
function Price({ plan, isLarge }: { plan: PremiumPlan; isLarge: boolean }) {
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
    <Text
      style={[isLarge ? textStyles.display : textStyles.title, { color: c.ink }]}
      maxFontSizeMultiplier={isLarge ? displayMaxScale : undefined}
    >
      {offer.displayPrice}
      <Text style={textStyles.rowTitle}> a month</Text>
    </Text>
  );
}

function Subscribe({ plan, isPrimary }: { plan: PremiumPlan; isPrimary: boolean }) {
  const purchase = usePremiumPurchase();
  return (
    <Button
      label={plan === 'viewer' ? 'Subscribe' : 'Subscribe as an owner'}
      variant={isPrimary ? 'primary' : 'secondary'}
      disabled={!purchase.offerFor(plan) || purchase.busy !== 'idle'}
      isLoading={purchase.busy === 'buying' || purchase.busy === 'verifying'}
      onPress={() => void purchase.buy(plan)}
    />
  );
}

/** The plan the page opens with: its price over the header, and the one orange button. */
export function FirstOffer({ plan, lift }: { plan: PremiumPlan; lift: number }) {
  const c = useColors();
  return (
    <OverlapCard lift={lift}>
      <View style={styles.first}>
        <Price plan={plan} isLarge />
        <Subscribe plan={plan} isPrimary />
        <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
          Renews every month until you cancel
        </Text>
      </View>
    </OverlapCard>
  );
}

/** A second plan on sale, under its own picture of a house. */
export function OfferCard({
  plan,
  freeReveals,
  isPrimary,
}: {
  plan: PremiumPlan;
  freeReveals: number;
  isPrimary: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.card, { borderColor: c.line }]}>
      <View style={styles.photo}>
        <Photo source={PICTURES.houseBanner} />
      </View>
      <View style={styles.cardWords}>
        <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
          {`Premium for ${WHO[plan]}`}
        </Text>
        <Text style={[textStyles.body, styles.what, { color: c.muted }]}>
          {plan === 'owner'
            ? OWNER_GAIN
            : `More owner numbers each month than the ${freeReveals} everyone gets free.`}
        </Text>
        <View style={styles.price}>
          <Price plan={plan} isLarge={false} />
        </View>
        <Subscribe plan={plan} isPrimary={isPrimary} />
      </View>
    </View>
  );
}

/** What the navy card says for each state of a plan already paid for. */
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

/** A plan already held, in navy, with the way to manage it in the store. */
export function HeldCard({
  plan,
  membership,
  lift,
}: {
  plan: PremiumPlan;
  membership: Membership;
  lift?: number;
}) {
  const c = useColors();
  const purchase = usePremiumPurchase();
  const { badge, lead, big, after } = heldWords(membership);
  return (
    <View
      style={[styles.held, { backgroundColor: c.ink }, lift !== undefined && { marginTop: -lift }]}
    >
      <View style={styles.heldTop}>
        <Text
          style={[textStyles.titleSmall, styles.heldTitle, { color: c.onInk }]}
          accessibilityRole="header"
        >
          {`Premium\nfor ${WHO[plan]}`}
        </Text>
        <View style={[styles.badge, { backgroundColor: c.properties }]}>
          <Icon name={membership.state === 'active' ? 'check' : 'clock'} size={20} color={c.ink} />
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{badge}</Text>
        </View>
      </View>
      <View accessible style={styles.heldWords}>
        {lead ? <Text style={[textStyles.body, { color: c.onInk }]}>{lead}</Text> : null}
        {/* `big` is a date when a line leads to it, drawn larger than the sentences. */}
        <Text style={[lead ? textStyles.pageTitle : textStyles.title, { color: c.onInk }]}>
          {big}
        </Text>
        {after ? <Text style={[textStyles.body, { color: c.onInk }]}>{after}</Text> : null}
      </View>
      <Button
        label={`Manage in ${STORE_NAME}`}
        variant={membership.state === 'on_hold' ? 'primary' : 'secondary'}
        onPress={() => void purchase.manage(plan)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  first: { gap: 12 },
  centre: { textAlign: 'center' },
  card: {
    marginTop: 28,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photo: { height: 150 },
  cardWords: { padding: 18 },
  what: { marginTop: 4 },
  price: { marginTop: 16, marginBottom: 12 },
  held: {
    padding: 20,
    borderRadius: radius.sheet,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  heldTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heldTitle: { flex: 1 },
  badge: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  heldWords: { marginTop: 30, marginBottom: 18, gap: 6 },
});
