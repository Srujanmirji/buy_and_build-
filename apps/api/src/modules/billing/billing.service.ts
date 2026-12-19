import { randomUUID } from 'node:crypto';

import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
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
import type { Gateway, Plan, SubscriptionStatus } from './billing.schema.js';
import { storeAdapter, UnknownPurchaseError, type StoreGateway } from './store-adapters.js';
import type {
  AdminMembershipCount,
  AdminMembershipRow,
  BillingRepository,
  SubscriptionRow,
} from './billing.repository.js';

type Repository = Pick<
  BillingRepository,
  | 'abandon'
  | 'applyState'
  | 'countsForAdmin'
  | 'entitledAmong'
  | 'findByGatewayId'
  | 'findLatestForUser'
  | 'findOpenForUser'
  | 'insertPending'
  | 'insertStore'
  | 'listForAdmin'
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

const ADMIN_LIST_LIMIT = 200;

export interface AdminMembershipList {
  counts: AdminMembershipCount[];
  rows: (AdminMembershipRow & { isEntitled: boolean })[];
}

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
    const pricePaise = await this.salePricePaise(plan);
    if (!config || pricePaise === null) {
      throw new ConflictError('BILLING_UNAVAILABLE', 'Membership is not on sale right now.');
    }
    return { config, pricePaise };
  }

  /** What an admin has put this plan on sale for, or null when it is not on sale. */
  private async salePricePaise(plan: Plan): Promise<number | null> {
    return plan === 'owner'
      ? ((await this.premium.getOwnerOffer())?.pricePaise ?? null)
      : this.viewerPricePaise();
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
    const known = await this.repository.findByGatewayId(gatewaySubscriptionId);
    if (!known) return null;
    return known.gateway === 'cashfree'
      ? this.applyCashfreeState(known)
      : this.applyStoreState(known, known.gateway);
  }

  private async applyCashfreeState(known: SubscriptionRow): Promise<SubscriptionRow | null> {
    const config = readCashfreeConfig();
    if (!config) return null;

    const askedAt = this.now();
    const live = await getCashfreeSubscription(config, known.gatewaySubscriptionId);
    const status = toSubscriptionState(live.status);
    // Paid through the next charge date while active; otherwise keep what was paid for.
    return this.record(known, status, status === 'active' ? live.nextChargeAt : null, askedAt);
  }

  /**
   * The same single writer for an app-store purchase: asks the store, records
   * it, and acknowledges it once it is ours (Google refunds what is not).
   */
  private async applyStoreState(
    known: SubscriptionRow,
    gateway: StoreGateway,
  ): Promise<SubscriptionRow | null> {
    const store = storeAdapter(gateway);
    if (!store) return null;

    const askedAt = this.now();
    const live = await store.lookup(known.gatewaySubscriptionId);
    const row = await this.record(known, live.status, live.periodEnd, askedAt);
    if (
      !live.isAcknowledged &&
      (live.status === 'active' || live.status === 'cancelled') &&
      row.productId
    ) {
      await store.acknowledge(row.productId, row.gatewaySubscriptionId);
    }
    return row;
  }

  private async record(
    known: SubscriptionRow,
    status: SubscriptionStatus | null,
    periodEnd: Date | null,
    askedAt: Date,
  ): Promise<SubscriptionRow> {
    if (!status) {
      await this.repository.touch(known.gatewaySubscriptionId, askedAt);
      return known;
    }

    await this.repository.applyState({
      cancelRequestedAt: status === 'cancelled' ? askedAt : undefined,
      checkedAt: askedAt,
      currentPeriodEnd: periodEnd ?? undefined,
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

  /** The Android app bought from Google Play and hands over the purchase token. */
  verifyPlay(
    user: { id: string },
    input: { plan: Plan; purchaseToken: string },
  ): Promise<MembershipView> {
    return this.verifyStore('play', user, { plan: input.plan, purchaseId: input.purchaseToken });
  }

  /** The iOS app bought from the App Store and hands over the original transaction id. */
  verifyApple(
    user: { id: string },
    input: { originalTransactionId: string; plan: Plan },
  ): Promise<MembershipView> {
    return this.verifyStore('apple', user, {
      plan: input.plan,
      purchaseId: input.originalTransactionId,
    });
  }

  /**
   * A store purchase made in an app. Nothing in the request is believed: the
   * store is asked, and the purchase must be for this app's product for this
   * plan and for this very account, so an id that leaked cannot be claimed by
   * someone else.
   */
  private async verifyStore(
    gateway: StoreGateway,
    user: { id: string },
    input: { plan: Plan; purchaseId: string },
  ): Promise<MembershipView> {
    const store = storeAdapter(gateway);
    if (!store || (await this.salePricePaise(input.plan)) === null) {
      throw new ConflictError('BILLING_UNAVAILABLE', 'Membership is not on sale right now.');
    }

    let live;
    try {
      live = await store.lookup(input.purchaseId);
    } catch (error) {
      // The store does not know this id: it is not a purchase, whatever the app says.
      if (error instanceof UnknownPurchaseError) {
        throw new BadRequestError(
          'INVALID_PURCHASE',
          `${store.label} does not know this purchase.`,
        );
      }
      throw error;
    }
    const isOurs =
      live.accountId?.toLowerCase() === user.id.toLowerCase() &&
      live.productId === store.productFor(input.plan);
    if (!isOurs || !live.status || !live.productId) {
      throw new BadRequestError('INVALID_PURCHASE', 'This purchase is not for your account.');
    }
    if (live.pricePaise === null || live.pricePaise <= 0) {
      throw new BadRequestError('INVALID_PURCHASE', 'This purchase is not priced in rupees.');
    }

    const known = await this.repository.findByGatewayId(input.purchaseId);
    if (known && known.userId !== user.id) {
      throw new ConflictError('PURCHASE_ALREADY_USED', 'This purchase belongs to another account.');
    }
    if (!known) {
      const row = await this.repository.insertStore({
        checkedAt: this.now(),
        currentPeriodEnd: live.periodEnd,
        gateway,
        plan: input.plan,
        pricePaise: BigInt(live.pricePaise),
        productId: live.productId,
        purchaseId: input.purchaseId,
        status: live.status,
        userId: user.id,
      });
      if (!row) {
        // Lost a race with the same id, or the member already has one open.
        const winner = await this.repository.findByGatewayId(input.purchaseId);
        if (winner?.userId !== user.id) {
          throw new ConflictError('ALREADY_SUBSCRIBED', 'You already have a membership.');
        }
      }
    }
    // Records the answer (idempotent for an id seen before) and acknowledges.
    await this.applyGatewayState(input.purchaseId);
    return this.membership(user.id, { plan: input.plan });
  }

  /** Stops future charges. They stay members until the date they have paid to. */
  async cancel(userId: string, plan: Plan = 'viewer'): Promise<MembershipView> {
    const config = readCashfreeConfig();
    const open = await this.repository.findOpenForUser(userId, plan);
    // Only the store can stop its subscription, and the app may not send people elsewhere to do it.
    if (open?.gateway === 'play') {
      throw new ConflictError('MANAGED_BY_GOOGLE_PLAY', 'Cancel this in the Google Play app.');
    }
    if (open?.gateway === 'apple') {
      throw new ConflictError('MANAGED_BY_APPLE', 'Cancel this in your Apple ID subscriptions.');
    }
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
    await this.record(open, toSubscriptionState(result.status), null, this.now());
    return this.membership(userId, { plan });
  }

  /** Whether one member is paid up. Reveals ask this for the allowance. */
  async isMember(userId: string, plan: Plan = 'viewer'): Promise<boolean> {
    return (await this.repository.entitledAmong([userId], plan, this.now())).has(userId);
  }

  /** Staff's list of memberships with who holds them and from which store. Reads our own table only; no store is asked. */
  async listForAdmin(input: {
    gateway?: Gateway;
    plan?: Plan;
    query?: string;
    status?: SubscriptionStatus;
  }): Promise<AdminMembershipList> {
    const now = this.now();
    const [rows, counts] = await Promise.all([
      this.repository.listForAdmin({ ...input, limit: ADMIN_LIST_LIMIT }),
      this.repository.countsForAdmin(),
    ]);
    return {
      counts,
      rows: rows.map((row) => ({
        ...row,
        isEntitled:
          row.status === 'active' ||
          (row.status === 'cancelled' && row.currentPeriodEnd !== null && row.currentPeriodEnd > now),
      })),
    };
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
