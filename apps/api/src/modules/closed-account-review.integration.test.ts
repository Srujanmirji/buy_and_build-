import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { IdentityRepository } from './identity/identity.repository.js';
import { NotificationsRepository } from './notifications/notifications.repository.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { AgentApplicationsRepository } from './referral/agent-applications.repository.js';
import { AgentApplicationsService } from './referral/agent-applications.service.js';
import { SellerRepository } from './seller/seller.repository.js';
import { SellerService } from './seller/seller.service.js';

/**
 * Staff deciding on an application whose applicant's account is gone. The
 * application outlives the account, so approval must look at the account too,
 * or it opens a shop (or a paid referral code) for nobody. Deletion here is
 * the real one, against real migrations, for sellers and agents alike.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

const KINDS = ['seller', 'agent'] as const;
type Kind = (typeof KINDS)[number];

async function setup(kind: Kind) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;

  await pg.exec(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const skuId = await one(
    `insert into catalogue.skus (sku_code, name, brand, category, unit)
     values ('CEM-1', 'Cement', 'acme', 'cement', 'bag') returning id`,
  );
  const applicant = await one(
    `insert into identity.users (phone) values ('+919800000301') returning id`,
  );
  const admin = await one(
    `insert into identity.users (phone, role) values ('+919800000302', 'admin') returning id`,
  );
  const listing = { pincodes: ['580020'], offers: [{ skuId, pricePaise: 36500 }] };
  const id =
    kind === 'seller'
      ? await one(
          `insert into identity.seller_applications
             (user_id, reference_number, status, submitted_at, business_name, wizard_data)
           values ($1, 'BNB-SELLER-2026-300001', 'submitted', now(), 'Dharwad Traders', $2) returning id`,
          [applicant, JSON.stringify({ listing })],
        )
      : await one(
          `insert into identity.agent_applications (user_id, reference_number, agent_type, status, submitted_at)
           values ($1, 'BNB-AGENT-2026-300001', 'independent_agent', 'submitted', now()) returning id`,
          [applicant],
        );

  const notifications = new NotificationsService(new NotificationsRepository());
  const service =
    kind === 'seller'
      ? new SellerService(new SellerRepository(db as never), {} as never, notifications)
      : new AgentApplicationsService(
          new AgentApplicationsRepository(db as never),
          {} as never,
          notifications,
        );
  const decide = (decision: string) =>
    service.review({
      id,
      decision,
      feedback: decision === 'approved' ? '' : 'Account closed',
      adminUserId: admin,
    });

  const count = async (table: string) => (await pg.query(`select 1 from ${table}`)).rows.length;
  /** Everything a decision can write. */
  const written = async () => ({
    status: (
      await pg.query<{ status: string }>(
        `select status from identity.${kind}_applications where id = $1`,
        [id],
      )
    ).rows[0]!.status,
    sellers: await count('identity.sellers'),
    pincodes: await count('identity.seller_pincodes'),
    offers: await count('catalogue.offers'),
    agents: await count('referral.agents'),
    notices: await count('notifications.notifications'),
  });

  return {
    db,
    pg,
    applicant,
    decide,
    written,
    deleteAccount: () =>
      new IdentityRepository(db as never).eraseAccount(applicant, async () => []),
    setDisabled: (isDisabled: boolean) =>
      pg.query(
        `update identity.users set disabled_at = ${isDisabled ? 'now()' : 'null'} where id = $1`,
        [applicant],
      ),
  };
}

const NOTHING = { status: 'submitted', sellers: 0, pincodes: 0, offers: 0, agents: 0, notices: 0 };
const LIVE = {
  seller: { ...NOTHING, status: 'approved', sellers: 1, pincodes: 1, offers: 1, notices: 1 },
  agent: { ...NOTHING, status: 'approved', agents: 1, notices: 1 },
};

for (const kind of KINDS) {
  test(`${kind}: a deleted account cannot be approved or asked for more, and nothing is written`, async () => {
    const { decide, written, deleteAccount } = await setup(kind);
    await deleteAccount();

    for (const decision of ['approved', 'more_info_required']) {
      await assert.rejects(decide(decision), {
        statusCode: 409,
        code: 'APPLICANT_DELETED',
        message: 'This applicant has deleted their account. Reject the application to clear it.',
      });
    }

    assert.deepEqual(await written(), NOTHING);
  });

  test(`${kind}: a deleted account's application can be rejected, without a notice`, async () => {
    const { decide, written, deleteAccount } = await setup(kind);
    await deleteAccount();

    await decide('rejected');

    assert.deepEqual(await written(), { ...NOTHING, status: 'rejected' });
  });

  test(`${kind}: a deleted account that staff switched back on is still deleted`, async () => {
    const { decide, written, deleteAccount, setDisabled } = await setup(kind);
    await deleteAccount();
    await setDisabled(false);

    await assert.rejects(decide('approved'), { code: 'APPLICANT_DELETED' });

    assert.deepEqual(await written(), NOTHING);
  });

  test(`${kind}: a suspended account cannot be approved until it is restored`, async () => {
    const { decide, written, setDisabled } = await setup(kind);
    await setDisabled(true);

    await assert.rejects(decide('approved'), { statusCode: 409, code: 'APPLICANT_SUSPENDED' });
    assert.deepEqual(await written(), NOTHING);

    await setDisabled(false);
    await decide('approved');
    assert.deepEqual(await written(), LIVE[kind]);
  });

  for (const decision of ['rejected', 'more_info_required']) {
    test(`${kind}: a suspended applicant is still told of ${decision}, to read once restored`, async () => {
      const { decide, written, setDisabled } = await setup(kind);
      await setDisabled(true);

      await decide(decision);

      assert.deepEqual(await written(), { ...NOTHING, status: decision, notices: 1 });
    });
  }

  test(`${kind}: an active applicant goes live, and approving twice keeps one of each`, async () => {
    const { decide, written } = await setup(kind);

    await decide('approved');
    assert.deepEqual(await written(), LIVE[kind]);

    await decide('approved');
    assert.deepEqual(await written(), { ...LIVE[kind], notices: 2 });
  });
}

/** The account is deleted while the upload is still being written to storage. */
for (const kind of KINDS) {
  test(`${kind}: a scan uploaded while the account is being deleted is refused, and its file removed`, async () => {
    const { db, pg, applicant, deleteAccount } = await setup(kind);
    const files = new Set<string>();
    const storage = {
      async save(folder: string, bytes: Buffer, contentType: string) {
        const key = `${folder}/scan`;
        files.add(key);
        await deleteAccount();
        return { key, contentType, sizeBytes: bytes.length };
      },
      async remove(key: string) {
        files.delete(key);
      },
    };
    const service =
      kind === 'seller'
        ? new SellerService(new SellerRepository(db as never), storage as never)
        : new AgentApplicationsService(new AgentApplicationsRepository(db as never), storage as never);
    // An agent's submitted application takes no more documents; a draft does.
    if (kind === 'agent') await pg.query(`update identity.agent_applications set status = 'draft'`);

    await assert.rejects(
      service.saveDocument(applicant, 'pan', Buffer.from('%PDF-1.4'), 'application/pdf', 'pan.pdf'),
      { statusCode: 401, code: 'ACCOUNT_DISABLED' },
    );

    const { rows } = await pg.query(`select 1 from identity.${kind}_application_documents`);
    assert.equal(rows.length, 0);
    assert.deepEqual([...files], []);
  });
}

test('agent: a draft or RERA change that lands after the account is deleted writes nothing', async () => {
  const { db, pg, applicant, deleteAccount } = await setup('agent');
  const repository = new AgentApplicationsRepository(db as never);
  const rera = { number: 'PRM/KA/RERA/1251/308/AG/1', state: 'Karnataka' };
  await pg.query(`update identity.agent_applications set status = 'approved'`);
  await deleteAccount();

  await assert.rejects(repository.setRera(applicant, rera), { code: 'ACCOUNT_DISABLED' });
  await assert.rejects(
    repository.saveDraft({
      userId: applicant,
      agentType: 'builder_representative',
      referenceNumber: 'BNB-AGENT-2026-300002',
      rera,
    }),
    { code: 'ACCOUNT_DISABLED' },
  );

  const { rows } = await pg.query('select agent_type, rera_number from identity.agent_applications');
  assert.deepEqual(rows, [{ agent_type: 'independent_agent', rera_number: null }]);
});
