import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { accountDeletionModules } from '../../account-deletion-modules.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { AccountDeletionService } from '../identity/account-deletion.service.js';
import { IdentityRepository } from '../identity/identity.repository.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { eraseReferralAccount } from './account-erasure.js';
import { ReferralRepository } from './referral.repository.js';
import { ReferralService } from './referral.service.js';

/**
 * What is left of an agent once their account is deleted, through the API's own
 * list of erasers and against real migrations.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

const CODE = 'BNBASHA1';

/** An approved agent who earned 2,000 points and was paid all of them. */
async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let next = 0;
  // +999 is a country code nobody has.
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone, full_name) values ($1, 'Asha Rao') returning id`,
        [`+9990000000${(next += 1)}`],
      )
    ).rows[0]!.id;
  const agentUser = await user();
  const seller = await user();
  await pg.query(
    `insert into referral.agents (code, user_id, agent_name, is_approved) values ($1, $2, 'Asha Rao', true)`,
    [CODE, agentUser],
  );

  const repository = new ReferralRepository(db as never);
  const award = () => repository.awardForApprovedListing(randomUUID(), CODE, seller);
  for (let listing = 0; listing < 5; listing += 1) assert.equal((await award()).paid, true);
  const { rows } = await pg.query<{ id: string }>(
    `insert into referral.withdrawals (agent_code, points, status, settled_at, payout_name, payout_last4, transfer_reference)
     values ($1, 2000, 'paid', now(), 'Asha Rao', '7890', 'UTR-1') returning id`,
    [CODE],
  );
  await pg.query(
    `insert into referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
     values ($1, 'withdrawal', -2000, $2, 'Withdrawal requested')`,
    [CODE, rows[0]!.id],
  );

  const deletion = new AccountDeletionService(
    {} as never,
    new IdentityRepository(db as never),
    accountDeletionModules(
      db as never,
      { removeFile: async () => {}, onFileRemovalFailed: () => {} },
      new NotificationsService(new NotificationsRepository()),
    ),
  );
  const agentRow = async () =>
    (await pg.query<Record<string, unknown>>('select * from referral.agents')).rows[0]!;

  return {
    agentRow,
    agentUser,
    award,
    db,
    deleteAgentAccount: () => deletion.eraseRestored(agentUser),
    pg,
    repository,
    seller,
    service: new ReferralService(repository),
  };
}

test('deleting an agent’s account replaces their name, and their code becomes unknown', async () => {
  const { agentRow, award, deleteAgentAccount, pg, seller, service } = await setup();
  assert.equal((await service.checkCode(CODE, seller)).isUsable, true);

  assert.equal(await deleteAgentAccount(), true);

  assert.equal((await agentRow()).agent_name, 'Deleted account');
  assert.doesNotMatch(JSON.stringify(await service.getAdminOverview()), /Asha/);
  assert.deepEqual(await service.checkCode(CODE, seller), {
    isUsable: false,
    agentName: null,
    reason: 'unknown_code',
  });

  // A listing that already carried the code is still approved, with no award.
  assert.deepEqual(await award(), { paid: false, reason: 'unknown_code' });
  // The database refuses it too, for an award that read the agent just before.
  await assert.rejects(
    pg.query(
      `insert into referral.ledger_entries (agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note)
       values ($1, 'earn', 400, $2, 'property', $3, 'Approved listing')`,
      [CODE, randomUUID(), seller],
    ),
    /not approved/,
  );
});

test('the code stays unknown whatever staff change on the closed record', async () => {
  const { award, deleteAgentAccount, repository, seller, service } = await setup();
  await deleteAgentAccount();

  for (const isRemoved of [true, false]) {
    await repository.updateAgent(CODE, { isRemoved });
    assert.equal((await service.checkCode(CODE, seller)).reason, 'unknown_code');
    assert.equal((await award()).paid, false);
  }
});

test('the ledger, payouts and staff totals of a deleted agent are kept', async () => {
  const { deleteAgentAccount, repository, service } = await setup();
  const ledger = await repository.listLedger(CODE);
  const withdrawals = await repository.listWithdrawals(CODE);
  assert.equal(ledger.length, 6);
  assert.equal(withdrawals[0]?.transferReference, 'UTR-1');

  await deleteAgentAccount();

  assert.deepEqual(await repository.listLedger(CODE), ledger);
  assert.deepEqual(await repository.listWithdrawals(CODE), withdrawals);
  assert.deepEqual((await service.getAdminOverview()).agents, [
    {
      agentName: 'Deleted account',
      approvedListings: 5,
      balancePoints: 0,
      code: CODE,
      isApproved: false,
      isRedemptionBlocked: false,
      isRemoved: false,
      lifetimeEarnedPoints: 2000,
    },
  ]);
});

test('deleting an agent’s account a second time changes nothing', async () => {
  const { agentRow, agentUser, db, deleteAgentAccount } = await setup();
  await deleteAgentAccount();
  const { updated_at: _first, ...before } = await agentRow();

  assert.equal(await deleteAgentAccount(), false);
  await eraseReferralAccount(db as never, agentUser);

  const { updated_at: _second, ...after } = await agentRow();
  assert.deepEqual(after, before);
});

test('an agent staff removed or whose account is disabled keeps their name and record', async () => {
  const { agentRow, agentUser, pg, repository, seller, service } = await setup();

  await pg.query('update identity.users set disabled_at = now() where id = $1', [agentUser]);
  assert.equal((await service.checkCode(CODE, seller)).agentName, 'Asha Rao');

  await repository.updateAgent(CODE, { isRemoved: true });
  assert.equal((await service.checkCode(CODE, seller)).reason, 'removed');
  assert.equal((await agentRow()).agent_name, 'Asha Rao');

  await repository.updateAgent(CODE, { isRemoved: false });
  assert.equal((await service.checkCode(CODE, seller)).isUsable, true);
});
