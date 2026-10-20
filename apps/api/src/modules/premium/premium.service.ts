import { BadRequestError } from '../../platform/http/app-error.js';
import type { PremiumRepository, PremiumSettingsRow } from './premium.repository.js';

type Repository = Pick<
  PremiumRepository,
  'findNoticeSeenAt' | 'getSettings' | 'markNoticeSeen' | 'saveSettings'
>;

/** A price nobody would type by accident, and a ceiling nobody would mean. */
const MAX_PRICE_PAISE = 10_000_000;
const MAX_FREE_TRIAL_MONTHS = 60;

/** What the site is allowed to know. */
export interface PublicPremium {
  isEnabled: boolean;
  pricePaise: number | null;
  freeTrialMonths: number | null;
  /** Set only when the price moved and this reader has not acknowledged it. */
  priceNotice: { previousPricePaise: number; pricePaise: number; changedAt: string } | null;
}

export interface AdminPremium extends Omit<PublicPremium, 'priceNotice'> {
  pricePaise: number;
  freeTrialMonths: number;
  previousPricePaise: number | null;
  priceChangedAt: string | null;
  updatedAt: string;
}

function toAdmin(row: PremiumSettingsRow): AdminPremium {
  return {
    isEnabled: row.isEnabled,
    pricePaise: Number(row.pricePaise),
    freeTrialMonths: row.freeTrialMonths,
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
      return { isEnabled: false, pricePaise: null, freeTrialMonths: null, priceNotice: null };
    }

    return {
      isEnabled: true,
      pricePaise: Number(row.pricePaise),
      freeTrialMonths: row.freeTrialMonths,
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

    if (typeof source.isEnabled !== 'boolean') {
      throw new BadRequestError('INVALID_ENABLED', 'Membership must be switched on or off.');
    }

    const current = await this.repository.getSettings();
    const hasPriceMoved = BigInt(pricePaise) !== current.pricePaise;

    return toAdmin(
      await this.repository.saveSettings({
        isEnabled: source.isEnabled,
        pricePaise: BigInt(pricePaise),
        freeTrialMonths,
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
