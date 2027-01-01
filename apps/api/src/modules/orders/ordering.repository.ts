import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { orderingSettings } from './orders.schema.js';

export interface OrderingSettingsRow {
  isOpen: boolean;
  updatedAt: Date;
}

const COLUMNS = { isOpen: orderingSettings.isOpen, updatedAt: orderingSettings.updatedAt };

export class OrderingRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async getSettings(): Promise<OrderingSettingsRow> {
    const [row] = await this.database.select(COLUMNS).from(orderingSettings).limit(1);

    // Seeded by the migration that created the table.
    if (!row) throw new Error('orders.ordering_settings has no row');
    return row;
  }

  async save(input: { isOpen: boolean; updatedBy: string }): Promise<OrderingSettingsRow> {
    const [row] = await this.database
      .update(orderingSettings)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(orderingSettings.id, true))
      .returning(COLUMNS);

    if (!row) throw new Error('orders.ordering_settings has no row');
    return row;
  }
}
