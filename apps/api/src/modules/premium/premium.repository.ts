import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { users } from '../identity/identity.schema.js';
import { settings } from './premium.schema.js';

export interface PremiumSettingsRow {
  isEnabled: boolean;
  isBillingEnabled: boolean;
  isOwnerBillingEnabled: boolean;
  ownerPricePaise: bigint;
  pricePaise: bigint;
  freeTrialMonths: number;
  freeMonthlyReveals: number;
  memberMonthlyReveals: number;
  previousPricePaise: bigint | null;
  priceChangedAt: Date | null;
  updatedAt: Date;
}

const COLUMNS = {
  isEnabled: settings.isEnabled,
  isBillingEnabled: settings.isBillingEnabled,
  isOwnerBillingEnabled: settings.isOwnerBillingEnabled,
  ownerPricePaise: settings.ownerPricePaise,
  pricePaise: settings.pricePaise,
  freeTrialMonths: settings.freeTrialMonths,
  freeMonthlyReveals: settings.freeMonthlyReveals,
  memberMonthlyReveals: settings.memberMonthlyReveals,
  previousPricePaise: settings.previousPricePaise,
  priceChangedAt: settings.priceChangedAt,
  updatedAt: settings.updatedAt,
};

export class PremiumRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async getSettings(): Promise<PremiumSettingsRow> {
    const [row] = await this.database.select(COLUMNS).from(settings).limit(1);

    // Seeded by the migration that created the table. If it is missing, the
    // deploy is broken in a way that guessing a price would only hide.
    if (!row) throw new Error('premium.settings has no row');
    return row;
  }

  async saveSettings(input: {
    isEnabled: boolean;
    isBillingEnabled: boolean;
    isOwnerBillingEnabled: boolean;
    ownerPricePaise: bigint;
    pricePaise: bigint;
    freeTrialMonths: number;
    freeMonthlyReveals: number;
    memberMonthlyReveals: number;
    previousPricePaise: bigint | null;
    priceChangedAt: Date | null;
    updatedBy: string;
  }): Promise<PremiumSettingsRow> {
    const [row] = await this.database
      .update(settings)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(settings.id, true))
      .returning(COLUMNS);

    if (!row) throw new Error('premium.settings has no row');
    return row;
  }

  async findNoticeSeenAt(userId: string): Promise<Date | null> {
    const [row] = await this.database
      .select({ seenAt: users.premiumNoticeSeenAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row?.seenAt ?? null;
  }

  async markNoticeSeen(userId: string): Promise<void> {
    await this.database
      .update(users)
      .set({ premiumNoticeSeenAt: new Date() })
      .where(eq(users.id, userId));
  }
}
