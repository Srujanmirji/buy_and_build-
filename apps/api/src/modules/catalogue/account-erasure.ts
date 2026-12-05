import { eq } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { productReports } from './catalogue.schema.js';

/** The catalogue's part of deleting an account: the material reports they sent go. Safe to run twice. */
export async function eraseCatalogueAccount(tx: Executor, userId: string): Promise<void> {
  await tx.delete(productReports).where(eq(productReports.reporterUserId, userId));
}
