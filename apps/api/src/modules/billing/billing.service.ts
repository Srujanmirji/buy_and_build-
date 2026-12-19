import { randomUUID } from 'node:crypto';

import { ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import {
  cancelCashfreeSubscription,
  createCashfreeSubscription,
  ensureCashfreePlan,
  getCashfreeSubscription,
  toSubscriptionState,
} from '../payments/cashfree-subscriptions.js';
import {
  CashfreeError,
  readCashfreeConfig,
  type CashfreeConfig,
  type ReconcileFailure,
} from '../payments/cashfree.js';
import type { PremiumService } from '../premium/premium.service.js';
import type { Plan, SubscriptionStatus } from './billing.schema.js';
import type { BillingRepository, SubscriptionRow } from './billing.repository.js';

type Repository = Pick<
  BillingRepository,
  | 'abandon'
  | 'applyState'
  | 'entitledAmong'
  | 'findByGatewayId'
  | 'findLatestForUser'
  | 'findOpenForUser'
  | 'insertPending'
  | 'listStale'
  | 'setSession'
  | 'touch'
>;
type Premium = Pick<PremiumService, 'getForAdmin' | 'getOwnerOffer'>;

/** A subscription nobody authorised in this long lapses at Cashfree, and its slot is free again. */
const AUTHORISE_WITHIN_MS = 24 * 60 * 60 * 1000;
/** How long the reconciler trusts the last answer: soon for one settling, rarely for a paid-up one. */
const SETTLING_STALE_MS = 10 * 60 * 1000;
const ACTIVE_STALE_MS = 6 * 60 * 60 * 1000;
const RECONCILE_BATCH = 50;
/** A page asking "how is it going?" repeatedly may not make Cashfree answer every time. */
const REFRESH_EVERY_MS = 10 * 1000;

/** What the membership page needs. Never the checkout session, never Cashfree's ids. */
export interface MembershipView {
  /** Paid up right now. */
  isMember: boolean;
  /** Still a member to this date even though they cancelled. */
  endsAt: string | null;
  /** ISO date of the next charge while active. */
  renewsAt: string | null;
  /** none: never subscribed, or the last one is over. */
  state: 'none' | SubscriptionStatus;
}

export interface CheckoutIntent {
  /** Opens Cashfree's checkout. The only secret-ish thing the browser holds. */
  paymentSessionId: string;
  isTestMode: boolean;
}

/** The Cashfree phone format: ten digits, no country code. */
function tenDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

/**
 * Paid membership, bought through Cashfree Subscriptions.
 *
 * One rule runs through it: what a membership is comes from Cashfree, asked
 * for server-side (`applyGatewayState`). A webhook only says *which*
 * subscription to look at; the browser's redirect says nothing at all. So a
 * forged, duplicated or reordered message can at worst cause one more lookup.
 */
export class BillingService {
  constructor(
    private readonly repository: Repository,
    private readonly premium: Premium,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Cashfree switched on, and an admin has put this plan on sale. */
  private async requireOnSale(plan: Plan): Promise<{ config: CashfreeConfig; pricePaise: number }> {
    const config = readCashfreeConfig();
    const pricePaise =
      plan === 'owner'
        ? ((await this.premium.getOwnerOffer())?.pricePaise ?? null)
        : await this.viewerPricePaise();
    if (!config || pricePaise === null) {
      throw new ConflictError('BILLING_UNAVAILABLE', 'Membership is not on sale right now.');
    }
    return { config, pricePaise };
  }

  private async viewerPricePaise(): Promise<number | null> {
    const settings = await this.premium.getForAdmin();
    return settings.isEnabled && settings.isBillingEnabled ? settings.pricePaise : null;
  }

  /**
   * Starts a membership and returns what opens the checkout.
   *
   * The price is read here, never taken from the request. A member who already
   * has one open gets that one back (to finish authorising) rather than a
   * second, which would charge them twice.
   */
  async start(user: { id: string; phone: string }, plan: Plan = 'viewer'): Promise<CheckoutIntent> {
    const { config, pricePaise } = await this.requireOnSale(plan);

    const open = await this.repository.findOpenForUser(user.id, plan);
    if (open) {
      const current = await this.refreshOpen(open);
      if (current?.status === 'pending' && current.sessionId) {
        return { paymentSessionId: current.sessionId, isTestMode: config.mode === 'sandbox' };
      }
      // Ended at Cashfree since (a lapsed link, say): the slot is free, go on.
      if (current && ['pending', 'active', 'on_hold'].includes(current.status)) {
        throw new ConflictError('ALREADY_SUBSCRIBED', 'You already have a membership.');
      }
    }

    // The plan id carries the price: a changed price is a new plan, and
    // members already paying keep the plan they agreed to.
    const planId =
      plan === 'owner' ? `bnb_owner_monthly_${pricePaise}` : `bnb_monthly_${pricePaise}`;
    await ensureCashfreePlan(config, { amountPaise: pricePaise, planId });

    const row = await this.repository.insertPending({
      gatewaySubscriptionId: `bnb_sub_${randomUUID().replaceAll('-', '')}`,
      plan,
      pricePaise: BigInt(pricePaise),
      userId: user.id,
    });
    if (!row) throw new ConflictError('ALREADY_SUBSCRIBED', 'You already have a membership.');

    try {
      const created = await createCashfreeSubscription(config, {
        customerPhone: tenDigits(user.phone),
        expiresAt: new Date(this.now().getTime() + AUTHORISE_WITHIN_MS),
        planId,
        returnUrl: config.siteOrigin ? `${config.siteOrigin}/premium` : undefined,
        subscriptionId: row.gatewaySubscriptionId,
      });
      if (!created.sessionId)
        throw new Error('Cashfree opened a subscription with no checkout session');
      await this.repository.setSession(row.id, created.sessionId);
      return { paymentSessionId: created.sessionId, isTestMode: config.mode === 'sandbox' };
    } catch (error) {
      // Free the member's one open slot so they can try again.
      await this.repository.abandon(row.id);
      throw error;
    }
  }

  /**
   * The open subscription as Cashfree now has it. One Cashfree has no record of
   * (we crashed before it was created) is abandoned, so it cannot lock the
   * member out; null says it is gone.
   */
  private async refreshOpen(open: SubscriptionRow): Promise<SubscriptionRow | null> {
    try {
      return (await this.applyGatewayState(open.gatewaySubscriptionId)) ?? open;
    } catch (error) {
      if (open.status === 'pending' && error instanceof CashfreeError && error.status === 404) {
        await this.repository.abandon(open.id);
        return null;
      }
      throw error;
    }
  }

  /**
   * Asks Cashfree how a subscription stands and records it.
   *
   * The single writer: the webhook, the member's "confirm", the cancel and the
   * reconciler all land here, so each is safe to repeat and to reorder. An
   * unknown subscription is ignored (a webhook for another product), and a
   * status we do not recognise changes nothing.
   */
  async applyGatewayState(gatewaySubscriptionId: string): Promise<SubscriptionRow | null> {
    const config = readCashfreeConfig();
    if (!config) return null;
    const known = await this.repository.findByGatewayId(gatewaySubscriptionId);
    if (!known) return null;

    const askedAt = this.now();
    const live = await getCashfreeSubscription(config, gatewaySubscriptionId);
    return this.record(known, live.status, live.nextChargeAt, askedAt);
  }

  private async record(
    known: SubscriptionRow,
    gatewayStatus: string,
    nextChargeAt: Date | null,
    askedAt: Date,
  ): Promise<SubscriptionRow> {
    const status = toSubscriptionState(gatewayStatus);
    if (!status) {
      await this.repository.touch(known.gatewaySubscriptionId, askedAt);
      return known;
    }

    await this.repository.applyState({
      cancelRequestedAt: status === 'cancelled' ? askedAt : undefined,
      checkedAt: askedAt,
      // Paid through the next charge date while active; otherwise keep what was paid for.
      currentPeriodEnd: status === 'active' && nextChargeAt ? nextChargeAt : undefined,
      gatewaySubscriptionId: known.gatewaySubscriptionId,
      status,
    });
    return (await this.repository.findByGatewayId(known.gatewaySubscriptionId)) ?? known;
  }

  /** Where this member's membership stands, after asking Cashfree if one is still open. */
  async membership(
    userId: string,
    options: { refresh?: boolean; plan?: Plan } = {},
  ): Promise<MembershipView> {
    const plan = options.plan ?? 'viewer';
    const open = await this.repository.findOpenForUser(userId, plan);
    const isDue = open && this.now().getTime() - open.checkedAt.getTime() >= REFRESH_EVERY_MS;
    if (open && options.refresh && isDue) await this.refreshOpen(open);

    const latest = await this.repository.findLatestForUser(userId, plan);
    const isMember = await this.isMember(userId, plan);
    if (!latest) return { isMember, endsAt: null, renewsAt: null, state: 'none' };

    const isOver = latest.status === 'expired' || (latest.status === 'cancelled' && !isMember);
    return {
      isMember,
      endsAt:
        latest.status === 'cancelled' && isMember
          ? (latest.currentPeriodEnd?.toISOString() ?? null)
          : null,
      renewsAt:
        latest.status === 'active' ? (latest.currentPeriodEnd?.toISOString() ?? null) : null,
      state: isOver ? 'none' : latest.status,
    };
  }

  /** Stops future charges. They stay members until the date they have paid to. */
  async cancel(userId: string, plan: Plan = 'viewer'): Promise<MembershipView> {
    const config = readCashfreeConfig();
    const open = await this.repository.findOpenForUser(userId, plan);
    if (!open || !config)
      throw new NotFoundError('NO_MEMBERSHIP', 'You have no membership to cancel.');

    let result;
    try {
      result = await cancelCashfreeSubscription(config, open.gatewaySubscriptionId);
    } catch (error) {
      // Never authorised, or unknown to Cashfree: nothing is charging, and
      // Cashfree lapses it by itself. Free the slot here.
      if (open.status === 'pending' && error instanceof CashfreeError && error.status < 500) {
        await this.repository.abandon(open.id);
        return this.membership(userId, { plan });
      }
      throw error;
    }
    // Stamped after Cashfree answered: a lookup that began before the cancel
    // landed may still read ACTIVE, and must not be newer than this.
    await this.record(open, result.status, null, this.now());
    return this.membership(userId, { plan });
  }

  /** Whether one member is paid up. Reveals ask this for the allowance. */
  async isMember(userId: string, plan: Plan = 'viewer'): Promise<boolean> {
    return (await this.repository.entitledAmong([userId], plan, this.now())).has(userId);
  }

  /** Which of these members are paid up, in one query. */
  entitledAmong(userIds: string[], plan: Plan = 'viewer'): Promise<Set<string>> {
    return this.repository.entitledAmong(userIds, plan, this.now());
  }

  /** A verified webhook named this subscription: look at it. */
  async recordWebhook(gatewaySubscriptionId: string): Promise<void> {
    await this.applyGatewayState(gatewaySubscriptionId);
  }

  /**
   * Asks Cashfree about memberships nobody has heard about for a while, so a
   * webhook that never arrived does not leave someone paying and not a member,
   * or a member who stopped paying.
   */
  async reconcile(): Promise<{ checked: number; failures: ReconcileFailure[] }> {
    const now = this.now().getTime();
    const ids = await this.repository.listStale({
      activeBefore: new Date(now - ACTIVE_STALE_MS),
      limit: RECONCILE_BATCH,
      settlingBefore: new Date(now - SETTLING_STALE_MS),
    });
    const failures: ReconcileFailure[] = [];
    for (const id of ids) {
      try {
        await this.applyGatewayState(id);
      } catch (error) {
        failures.push({ error, id });
        // Asked, and no answer: back of the queue, not the front forever.
        await this.repository.touch(id, this.now());
      }
    }
    return { checked: ids.length, failures };
  }
}
