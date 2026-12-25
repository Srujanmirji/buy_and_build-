/**
 * Checks that the sealing keys at hand open what a database holds. A restored
 * database is no use if its PANs and payout account numbers cannot be read.
 * See docs/engineering/runbooks/restore.md.
 *
 *   node dist/src/scripts/check-sealed-values.js
 *
 * Run with the restored database as DATABASE_URL and the API's own
 * IDENTITY_NUMBER_KEY and PAYOUT_ACCOUNT_KEY. It opens the newest sealed value
 * of each kind and changes nothing. No number is ever printed.
 */
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { panContext } from '../modules/identity/identity-numbers.js';
import { agentApplications, sellerApplications } from '../modules/identity/identity.schema.js';
import { openAccountNumber } from '../modules/referral/payout-account.js';
import { agents } from '../modules/referral/referral.schema.js';
import { providerVerificationChecks as checks } from '../modules/trades/trades.schema.js';
import { readSealKey, unseal } from '../platform/crypto/seal.js';

type Result = 'opened' | 'DID NOT OPEN' | 'none stored';

export interface SealedReport {
  agentApplications: Result;
  sellerApplications: Result;
  providerChecks: Result;
  payoutAccounts: Result;
}

function tryOpen(value: string | null | undefined, open: (sealed: string) => string): Result {
  if (!value) return 'none stored';
  try {
    open(value);
    return 'opened';
  } catch {
    // The one thing this script is here to report; it exits with an error for it.
    return 'DID NOT OPEN';
  }
}

export async function checkSealedValues(
  db: NodePgDatabase,
  env: Record<string, string | undefined> = process.env,
): Promise<SealedReport> {
  const need = (name: string) => {
    const key = readSealKey(env, name);
    if (!key) throw new Error(`${name} is not set`);
    return key;
  };
  const identity = need('IDENTITY_NUMBER_KEY');
  const payout = need('PAYOUT_ACCOUNT_KEY');

  const [agentApplication] = await db
    .select({ owner: agentApplications.userId, sealed: agentApplications.panEnc })
    .from(agentApplications)
    .where(isNotNull(agentApplications.panEnc))
    .orderBy(desc(agentApplications.updatedAt))
    .limit(1);
  const [sellerApplication] = await db
    .select({ owner: sellerApplications.userId, sealed: sellerApplications.panEnc })
    .from(sellerApplications)
    .where(isNotNull(sellerApplications.panEnc))
    .orderBy(desc(sellerApplications.updatedAt))
    .limit(1);
  const [providerCheck] = await db
    .select({ owner: checks.providerId, sealed: checks.referenceEnc })
    .from(checks)
    .where(and(eq(checks.kind, 'identity'), isNotNull(checks.referenceEnc)))
    .orderBy(desc(checks.uploadedAt))
    .limit(1);
  const [agent] = await db
    .select({ code: agents.code, sealed: agents.payoutAccountEnc })
    .from(agents)
    .where(isNotNull(agents.payoutAccountEnc))
    .orderBy(desc(agents.updatedAt))
    .limit(1);

  return {
    agentApplications: tryOpen(agentApplication?.sealed, (sealed) =>
      unseal(identity, panContext.agentApplication(agentApplication!.owner), sealed),
    ),
    sellerApplications: tryOpen(sellerApplication?.sealed, (sealed) =>
      unseal(identity, panContext.sellerApplication(sellerApplication!.owner), sealed),
    ),
    providerChecks: tryOpen(providerCheck?.sealed, (sealed) =>
      unseal(identity, panContext.providerCheck(providerCheck!.owner), sealed),
    ),
    payoutAccounts: tryOpen(agent?.sealed, (sealed) =>
      openAccountNumber(payout, agent!.code, sealed),
    ),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Imported here, not at the top, so the tests can use the function without
  // a DATABASE_URL.
  const { database, databasePool } = await import('../platform/database/database.js');
  checkSealedValues(database)
    .then((report) => {
      for (const [kind, result] of Object.entries(report)) {
        process.stdout.write(`${kind}: ${result}\n`);
      }
      if (Object.values(report).includes('DID NOT OPEN')) process.exitCode = 1;
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
