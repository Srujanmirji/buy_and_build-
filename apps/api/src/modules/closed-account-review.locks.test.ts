import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../platform/database/scratch-postgres.js';
import { erasedPhone } from './identity/erased-phone.js';
import { AgentApplicationsRepository } from './referral/agent-applications.repository.js';
import { SellerRepository } from './seller/seller.repository.js';

/**
 * An approval that lands while its applicant's account is being deleted. Both
 * lock the account first and the application second, so the approval waits,
 * then finds the account gone. Were the application locked first, the deletion
 * would wait for the approval and the approval for the deletion: a deadlock.
 *
 * Only a real server has a second connection to race with, so this needs
 * TEST_DATABASE_URL.
 */
for (const kind of ['seller', 'agent'] as const) {
  test(
    `an approval racing the ${kind}'s account deletion waits, then is refused`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool } = await scratchPostgres(t);
      const one = async (statement: string, params: unknown[] = []) =>
        (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
      const userId = await one(
        `insert into identity.users (phone) values ('+919800000311') returning id`,
      );
      const admin = await one(
        `insert into identity.users (phone) values ('+919800000312') returning id`,
      );
      const id =
        kind === 'seller'
          ? await one(
              `insert into identity.seller_applications (user_id, reference_number, status, submitted_at, business_name)
               values ($1, 'BNB-SELLER-2026-300011', 'submitted', now(), 'Dharwad Traders') returning id`,
              [userId],
            )
          : await one(
              `insert into identity.agent_applications (user_id, reference_number, agent_type, status)
               values ($1, 'BNB-AGENT-2026-300011', 'independent_agent', 'submitted') returning id`,
              [userId],
            );
      const decision = {
        id,
        status: 'approved' as const,
        reviewerFeedback: null,
        reviewedBy: admin,
      };
      const approve = () =>
        kind === 'seller'
          ? new SellerRepository(db).review(decision)
          : new AgentApplicationsRepository(db).review({
              ...decision,
              expectedStatus: 'submitted',
              newCode: 'BNBRACE1',
            });

      const deletion = await pool.connect();
      try {
        await deletion.query('begin');
        await deletion.query('select 1 from identity.users where id = $1 for update', [userId]);

        const approving = approve().then(
          () => 'approved',
          (error: Error & { code?: string }) => error.code,
        );
        for (let tries = 0; tries < 50; tries += 1) {
          const { rowCount } = await pool.query(
            `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          if (rowCount) break;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        // Deletion's own order: the application after the account.
        await deletion.query(
          `update identity.${kind}_applications set wizard_data = '{}' where user_id = $1`,
          [userId],
        );
        await deletion.query(
          'update identity.users set phone = $2, disabled_at = now() where id = $1',
          [userId, erasedPhone(userId)],
        );
        await deletion.query('commit');

        assert.equal(await approving, 'APPLICANT_DELETED');
      } finally {
        deletion.release();
      }
      const { rows } = await pool.query(
        'select 1 from identity.sellers union all select 1 from referral.agents',
      );
      assert.equal(rows.length, 0);
    },
  );
}

/** What an applicant sends. Only the personal details matter here. */
const APPLICATION = {
  aadhaarLast4: '4921',
  panNumber: null,
  panEnc: 'sealed',
  panLast4: '234F',
  primaryCity: 'Dharwad',
  wizardData: { contact: 'Asha' },
  submittedAt: new Date(),
};

for (const kind of ['seller', 'agent'] as const) {
  test(
    `a ${kind} application sent while the account is being deleted is refused, not kept`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool } = await scratchPostgres(t);
      const { rows: users } = await pool.query<{ id: string }>(
        `insert into identity.users (phone) values ('+919800000313') returning id`,
      );
      const userId = users[0]!.id;
      const submit = (): Promise<unknown> =>
        kind === 'seller'
          ? new SellerRepository(db).submit({
              ...APPLICATION,
              userId,
              referenceNumber: 'BNB-SELLER-2026-300013',
              sellerTypes: ['materials'],
              businessName: 'Dharwad Traders',
              businessType: null,
              gstin: null,
              bankAccountLast4: '8890',
              ifscCode: 'HDFC0001234',
              accountHolderName: 'Asha',
            })
          : new AgentApplicationsRepository(db).submit({
              ...APPLICATION,
              userId,
              referenceNumber: 'BNB-AGENT-2026-300013',
              agentType: 'independent_agent',
            });

      const deletion = await pool.connect();
      try {
        await deletion.query('begin');
        await deletion.query('select 1 from identity.users where id = $1 for update', [userId]);
        const submitting = submit().then(
          () => 'submitted',
          (error: Error & { code?: string }) => error.code,
        );
        for (let tries = 0; tries < 250; tries += 1) {
          const { rowCount } = await pool.query(
            `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          if (rowCount) break;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        await deletion.query(
          'update identity.users set phone = $2, disabled_at = now() where id = $1',
          [userId, erasedPhone(userId)],
        );
        await deletion.query('commit');

        assert.equal(await submitting, 'ACCOUNT_DISABLED');
      } finally {
        deletion.release();
      }
      assert.equal(
        (await pool.query(`select 1 from identity.${kind}_applications`)).rowCount,
        0,
      );
    },
  );
}

for (const kind of ['seller', 'agent'] as const) {
  test(
    `${kind}: a scan saved while the account is being deleted is refused, not kept`,
    { skip: needsPostgresServer },
    async (t) => {
      const { db, pool } = await scratchPostgres(t);
      const one = async (statement: string, params: unknown[] = []) =>
        (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
      const userId = await one(
        `insert into identity.users (phone) values ('+919800000314') returning id`,
      );
      const applicationId =
        kind === 'seller'
          ? await one(
              `insert into identity.seller_applications (user_id, reference_number, status, submitted_at, business_name)
               values ($1, 'BNB-SELLER-2026-300014', 'submitted', now(), 'Dharwad Traders') returning id`,
              [userId],
            )
          : await one(
              `insert into identity.agent_applications (user_id, reference_number, agent_type, status)
               values ($1, 'BNB-AGENT-2026-300014', 'independent_agent', 'draft') returning id`,
              [userId],
            );
      const repository =
        kind === 'seller' ? new SellerRepository(db) : new AgentApplicationsRepository(db);

      const deletion = await pool.connect();
      try {
        await deletion.query('begin');
        await deletion.query('select 1 from identity.users where id = $1 for update', [userId]);
        const saving = repository
          .saveDocument({
            userId,
            applicationId,
            kind: 'pan',
            storageKey: 'kyc/late',
            contentType: 'application/pdf',
            sizeBytes: 8,
            originalName: 'pan.pdf',
          })
          .then(
            () => 'saved',
            (error: Error & { code?: string }) => error.code,
          );
        for (let tries = 0; tries < 250; tries += 1) {
          const { rowCount } = await pool.query(
            `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          if (rowCount) break;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        await deletion.query(
          'update identity.users set phone = $2, disabled_at = now() where id = $1',
          [userId, erasedPhone(userId)],
        );
        await deletion.query('commit');

        assert.equal(await saving, 'ACCOUNT_DISABLED');
      } finally {
        deletion.release();
      }
      assert.equal(
        (await pool.query(`select 1 from identity.${kind}_application_documents`)).rowCount,
        0,
      );
    },
  );
}
