/**
 * Seals the PANs stored in the clear before sealing existed (migration 0091),
 * and blanks the plain values. Run once on each environment, after the deploy
 * that brings 0091, with IDENTITY_NUMBER_KEY set to the same key the API uses:
 *
 *   node dist/src/scripts/seal-identity-numbers.js
 *
 * Safe to run again, and safe while the API is taking traffic: each row is
 * sealed only if its plain value is still the one read, and a rerun finds
 * nothing left to do. It prints how many it sealed in each table.
 *
 * Run it once no instance of the previous release is left: an old instance
 * can still write a PAN in the clear. Any it wrote is sealed by a later run,
 * even on a row that was sealed before, since a plain value is always newer.
 */
import { and, eq, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { panContext } from '../modules/identity/identity-numbers.js';
import { agentApplications, sellerApplications } from '../modules/identity/identity.schema.js';
import { providerVerificationChecks as checks } from '../modules/trades/trades.schema.js';
import { readSealKey, seal } from '../platform/crypto/seal.js';

const BATCH = 200;

export interface SealReport {
  agentApplications: number;
  sellerApplications: number;
  providerChecks: number;
}

export async function sealIdentityNumbers(
  db: NodePgDatabase,
  env: Record<string, string | undefined> = process.env,
): Promise<SealReport> {
  const key = readSealKey(env, 'IDENTITY_NUMBER_KEY');
  if (!key) throw new Error('IDENTITY_NUMBER_KEY is not set: nothing was changed.');

  const sealPan = (pan: string, context: string) => ({
    enc: seal(key, context, pan),
    last4: pan.slice(-4),
  });

  // Each loop reads a batch still in the clear and seals it; a row changed in
  // the meantime (resubmitted, so already sealed) is left alone by the
  // `pan_number = read value` condition, and the loop ends when none are left.
  let agentCount = 0;
  for (;;) {
    const rows = await db
      .select({
        id: agentApplications.id,
        userId: agentApplications.userId,
        pan: agentApplications.panNumber,
      })
      .from(agentApplications)
      .where(isNotNull(agentApplications.panNumber))
      .limit(BATCH);
    if (rows.length === 0) break;
    for (const row of rows) {
      if (!row.pan) continue;
      const sealed = sealPan(row.pan, panContext.agentApplication(row.userId));
      const done = await db
        .update(agentApplications)
        .set({ panEnc: sealed.enc, panLast4: sealed.last4, panNumber: null })
        .where(and(eq(agentApplications.id, row.id), eq(agentApplications.panNumber, row.pan)))
        .returning({ id: agentApplications.id });
      agentCount += done.length;
    }
  }

  let sellerCount = 0;
  for (;;) {
    const rows = await db
      .select({
        id: sellerApplications.id,
        userId: sellerApplications.userId,
        pan: sellerApplications.panNumber,
      })
      .from(sellerApplications)
      .where(isNotNull(sellerApplications.panNumber))
      .limit(BATCH);
    if (rows.length === 0) break;
    for (const row of rows) {
      if (!row.pan) continue;
      const sealed = sealPan(row.pan, panContext.sellerApplication(row.userId));
      const done = await db
        .update(sellerApplications)
        .set({ panEnc: sealed.enc, panLast4: sealed.last4, panNumber: null })
        .where(and(eq(sellerApplications.id, row.id), eq(sellerApplications.panNumber, row.pan)))
        .returning({ id: sellerApplications.id });
      sellerCount += done.length;
    }
  }

  // Only identity checks hold a PAN; a GSTIN or licence number stays as it is.
  // A row may hold a plain PAN beside an older sealed one, if the previous
  // release overwrote it during the deploy: the plain one is newer, and wins.
  let checkCount = 0;
  for (;;) {
    const rows = await db
      .select({ id: checks.id, providerId: checks.providerId, pan: checks.reference })
      .from(checks)
      .where(and(eq(checks.kind, 'identity'), isNotNull(checks.reference)))
      .limit(BATCH);
    if (rows.length === 0) break;
    for (const row of rows) {
      if (!row.pan) continue;
      const sealed = sealPan(row.pan, panContext.providerCheck(row.providerId));
      const done = await db
        .update(checks)
        .set({ referenceEnc: sealed.enc, referenceLast4: sealed.last4, reference: null })
        .where(and(eq(checks.id, row.id), eq(checks.reference, row.pan)))
        .returning({ id: checks.id });
      checkCount += done.length;
    }
  }

  return {
    agentApplications: agentCount,
    sellerApplications: sellerCount,
    providerChecks: checkCount,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Imported here, not at the top, so the tests can use the function without
  // a DATABASE_URL.
  const { database, databasePool } = await import('../platform/database/database.js');
  sealIdentityNumbers(database)
    .then((report) => {
      process.stdout.write(
        `sealed: ${report.agentApplications} agent applications, ${report.sellerApplications} seller applications, ${report.providerChecks} provider identity checks\n`,
      );
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
