import { BadRequestError } from '../../platform/http/app-error.js';
import type { PremiumRepository, PremiumSettingsRow } from './premium.repository.js';

type Repository = Pick<
  PremiumRepository,
  'findNoticeSeenAt' | 'getSettings' | 'markNoticeSeen' | 'saveSettings'
>;

/** A price nobody would type by accident, and a ceiling nobody would mean. */
const MAX_PRICE_PAISE = 10_000_000;
const MAX_FREE_TRIAL_MONTHS = 60;
/** The same range the database CHECK holds it to. */
const MIN_MONTHLY_REVEALS = 1;
const MAX_MONTHLY_REVEALS = 1000;

/** What the site is allowed to know. */
export interface PublicPremium {
  isEnabled: boolean;
  /** Membership can actually be bought, not just seen. False through the free launch. */
  isPurchasable: boolean;
  pricePaise: number | null;
  /** Owners can buy the owner plan, not just see it. False through the free launch. */
  isOwnerPurchasable: boolean;
  /** Withheld like `pricePaise`: null unless owners can buy. */
  ownerPricePaise: number | null;
  freeTrialMonths: number | null;
  /**
   * Owner numbers every account may reveal a month, free. Sent even when
   * membership is off: it is what everyone gets, not a price.
   */
  freeMonthlyReveals: number;
  /** What a paying member gets a month: the app says it before asking anyone to subscribe. */
  memberMonthlyReveals: number;
  /** Set only when the price moved and this reader has not acknowledged it. */
  priceNotice: { previousPricePaise: number; pricePaise: number; changedAt: string } | null;
}

export interface AdminPremium extends Omit<
  PublicPremium,
  'priceNotice' | 'isPurchasable' | 'isOwnerPurchasable' | 'ownerPricePaise'
> {
  isBillingEnabled: boolean;
  isOwnerBillingEnabled: boolean;
  memberMonthlyReveals: number;
  ownerPricePaise: number;
  pricePaise: number;
  freeTrialMonths: number;
  previousPricePaise: number | null;
  priceChangedAt: string | null;
  updatedAt: string;
}

/** An allowance an admin typed, or the current one when the form left it out. */
function readAllowance(given: unknown, current: number, code: string, label: string): number {
  const value = given === undefined ? current : given;
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MIN_MONTHLY_REVEALS ||
    value > MAX_MONTHLY_REVEALS
  ) {
    throw new BadRequestError(
      code,
      `${label} must be a whole number between ${MIN_MONTHLY_REVEALS} and ${MAX_MONTHLY_REVEALS}.`,
    );
  }
  return value;
}

function toAdmin(row: PremiumSettingsRow): AdminPremium {
  return {
    isEnabled: row.isEnabled,
    isBillingEnabled: row.isBillingEnabled,
    isOwnerBillingEnabled: row.isOwnerBillingEnabled,
    ownerPricePaise: Number(row.ownerPricePaise),
    pricePaise: Number(row.pricePaise),
    freeTrialMonths: row.freeTrialMonths,
    freeMonthlyReveals: row.freeMonthlyReveals,
    memberMonthlyReveals: row.memberMonthlyReveals,
    previousPricePaise: row.previousPricePaise === null ? null : Number(row.previousPricePaise),
    priceChangedAt: row.priceChangedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PremiumService {
  constructor(private readonly repository: Repository) {}

  /**
   * What a visitor may see.
   *
   * When membership is switched off the price is withheld rather than sent with
   * a flag, because a price in the response is a price someone can render. The
   * only honest answer to "what does premium cost" when we are not selling it
   * is nothing at all.
   */
  async getPublic(userId?: string): Promise<PublicPremium> {
    const row = await this.repository.getSettings();

    if (!row.isEnabled) {
      return {
        isEnabled: false,
        isPurchasable: false,
        isOwnerPurchasable: false,
        ownerPricePaise: null,
        pricePaise: null,
        freeTrialMonths: null,
        freeMonthlyReveals: row.freeMonthlyReveals,
        memberMonthlyReveals: row.memberMonthlyReveals,
        priceNotice: null,
      };
    }

    return {
      isEnabled: true,
      isPurchasable: row.isBillingEnabled,
      isOwnerPurchasable: row.isOwnerBillingEnabled,
      ownerPricePaise: row.isOwnerBillingEnabled ? Number(row.ownerPricePaise) : null,
      pricePaise: Number(row.pricePaise),
      freeTrialMonths: row.freeTrialMonths,
      freeMonthlyReveals: row.freeMonthlyReveals,
      memberMonthlyReveals: row.memberMonthlyReveals,
      priceNotice: await this.noticeFor(row, userId),
    };
  }

  /**
   * The price change this person has not been told about yet.
   *
   * Signed-out visitors get nothing: there is nobody to notify, and no way to
   * remember that they were.
   */
  private async noticeFor(row: PremiumSettingsRow, userId?: string) {
    if (userId === undefined) return null;
    if (row.priceChangedAt === null || row.previousPricePaise === null) return null;

    const seenAt = await this.repository.findNoticeSeenAt(userId);
    if (seenAt !== null && seenAt >= row.priceChangedAt) return null;

    return {
      previousPricePaise: Number(row.previousPricePaise),
      pricePaise: Number(row.pricePaise),
      changedAt: row.priceChangedAt.toISOString(),
    };
  }

  /** How many owner numbers each account may reveal this month. */
  async monthlyRevealAllowance(): Promise<number> {
    return (await this.repository.getSettings()).freeMonthlyReveals;
  }

  /** How many owner numbers a paying member may reveal a month. */
  async memberMonthlyRevealAllowance(): Promise<number> {
    return (await this.repository.getSettings()).memberMonthlyReveals;
  }

  /** The owner plan as on sale right now, or null while it is off. */
  async getOwnerOffer(): Promise<{ pricePaise: number } | null> {
    const row = await this.repository.getSettings();
    return row.isEnabled && row.isOwnerBillingEnabled
      ? { pricePaise: Number(row.ownerPricePaise) }
      : null;
  }

  async getForAdmin(): Promise<AdminPremium> {
    return toAdmin(await this.repository.getSettings());
  }

  /**
   * Saves what an admin typed, and records a price change when the price
   * actually moved.
   *
   * Saving the same price again must not re-notify everyone — that is how a
   * notice stops meaning anything. Only a different number stamps a new
   * `priceChangedAt`, which is what every unread badge is measured against.
   */
  async save(input: unknown, adminUserId: string): Promise<AdminPremium> {
    const source = (input ?? {}) as Record<string, unknown>;

    const pricePaise = Number(source.pricePaise);
    if (!Number.isInteger(pricePaise) || pricePaise <= 0 || pricePaise > MAX_PRICE_PAISE) {
      throw new BadRequestError(
        'INVALID_PRICE',
        'The membership price must be a whole number of paise above zero.',
      );
    }

    const freeTrialMonths = Number(source.freeTrialMonths ?? 0);
    if (
      !Number.isInteger(freeTrialMonths) ||
      freeTrialMonths < 0 ||
      freeTrialMonths > MAX_FREE_TRIAL_MONTHS
    ) {
      throw new BadRequestError(
        'INVALID_FREE_TRIAL',
        `Free months must be a whole number between 0 and ${MAX_FREE_TRIAL_MONTHS}.`,
      );
    }

    // Left out by an older form: keep what is set rather than reset it.
    const current = await this.repository.getSettings();
    const freeMonthlyReveals = readAllowance(
      source.freeMonthlyReveals,
      current.freeMonthlyReveals,
      'INVALID_REVEAL_ALLOWANCE',
      'Contact reveals a month',
    );
    const memberMonthlyReveals = readAllowance(
      source.memberMonthlyReveals,
      current.memberMonthlyReveals,
      'INVALID_MEMBER_REVEAL_ALLOWANCE',
      'Contact reveals a month for members',
    );

    if (typeof source.isEnabled !== 'boolean') {
      throw new BadRequestError('INVALID_ENABLED', 'Membership must be switched on or off.');
    }

    // Left out by an older form: stays as it is. Charging is switched on only on purpose.
    if (source.isBillingEnabled !== undefined && typeof source.isBillingEnabled !== 'boolean') {
      throw new BadRequestError('INVALID_BILLING_ENABLED', 'Charging must be switched on or off.');
    }
    const isBillingEnabled = source.isBillingEnabled ?? current.isBillingEnabled;

    const isOwnerBillingEnabled = source.isOwnerBillingEnabled ?? current.isOwnerBillingEnabled;
    if (typeof isOwnerBillingEnabled !== 'boolean') {
      throw new BadRequestError('INVALID_BILLING_ENABLED', 'Charging must be switched on or off.');
    }
    const ownerPricePaise = source.ownerPricePaise ?? Number(current.ownerPricePaise);
    if (
      typeof ownerPricePaise !== 'number' ||
      !Number.isInteger(ownerPricePaise) ||
      ownerPricePaise <= 0 ||
      ownerPricePaise > MAX_PRICE_PAISE
    ) {
      throw new BadRequestError(
        'INVALID_OWNER_PRICE',
        'The owner price must be a whole number of paise above zero.',
      );
    }

    const hasPriceMoved = BigInt(pricePaise) !== current.pricePaise;

    return toAdmin(
      await this.repository.saveSettings({
        isEnabled: source.isEnabled,
        isBillingEnabled,
        isOwnerBillingEnabled,
        ownerPricePaise: BigInt(ownerPricePaise),
        pricePaise: BigInt(pricePaise),
        freeTrialMonths,
        freeMonthlyReveals,
        memberMonthlyReveals,
        previousPricePaise: hasPriceMoved ? current.pricePaise : current.previousPricePaise,
        priceChangedAt: hasPriceMoved ? new Date() : current.priceChangedAt,
        updatedBy: adminUserId,
      }),
    );
  }

  async acknowledgeNotice(userId: string): Promise<void> {
    await this.repository.markNoticeSeen(userId);
  }
}
