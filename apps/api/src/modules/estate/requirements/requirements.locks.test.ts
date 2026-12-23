import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import {
  needsPostgresServer,
  scratchPostgres,
} from '../../../platform/database/scratch-postgres.js';
import { eraseRevealsAccount } from '../../reveals/account-erasure.js';
import { RevealsRepository } from '../../reveals/reveals.repository.js';
import { eraseEstateAccount } from '../account-erasure.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import {
  RequirementReportsRepository,
  ResponseReportsRepository,
} from '../reports/requirement-reports.repository.js';
import { RequirementsRepository } from './requirements.repository.js';

/**
 * Responding to, reporting and taking down a requirement while someone deletes
 * it or their account. Only a real server has a second connection to race
 * with, so this needs TEST_DATABASE_URL.
 */
const BUYER_PHONE = '+919800000911';
const SELLER_PHONE = '+919800000912';

async function setup(t: TestContext) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string, params: unknown[] = []) =>
    (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
  const person = (phone: string) =>
    one(`insert into identity.users (phone, full_name) values ($1, 'Person') returning id`, [
      phone,
    ]);
  const buyer = await person(BUYER_PHONE);
  const seller = await person(SELLER_PHONE);
  const staff = await person('+919800000913');
  await pool.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status) values ($1, 'AG-LOCK', 'independent_agent', 'approved')`,
    [seller],
  );
  const post = () =>
    one(
      `insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference)
       values ($1, 'rent', array['apartment'], 'Hubballi', 'in_app') returning id`,
      [buyer],
    );
  const answered = await post();
  const unanswered = await post();
  const response = await one(
    `insert into estate.requirement_responses (requirement_id, responder_user_id, message) values ($1, $2, 'I have a flat') returning id`,
    [answered, seller],
  );
  const reveal = await one(
    `insert into reveals.contact_reveals (user_id, subject_type, subject_code, subject_name, phone, shared_with_owner)
     values ($1, 'listing', 'PROP-LOCK', 'Flat', $2, true) returning id`,
    [buyer, SELLER_PHONE],
  );
  return { db, pool, buyer, seller, staff, answered, unanswered, response, reveal };
}

type Setup = Awaited<ReturnType<typeof setup>>;

interface Race {
  /** Reports already open when the race starts. */
  reported?: (s: Setup) => [column: 'requirement_id' | 'response_id', id: string, reporter: string];
  /** What the deletion has already locked or done when the other side starts. */
  holds: (s: Setup) => string;
  act: (s: Setup) => Promise<unknown>;
  /** What the deletion does next, before it commits. */
  deletes: (tx: never, s: Setup) => Promise<unknown>;
  /** What the other side finds once the deletion has gone first. */
  after: unknown;
}

const holdAccount = (userId: string) =>
  `select 1 from identity.users where id = '${userId}' for update`;
const disable = (tx: { execute: (statement: string) => Promise<unknown> }, userId: string) =>
  tx.execute(`update identity.users set disabled_at = now() where id = '${userId}'`);
const eraseBuyer = async (tx: never, s: Setup) => {
  await eraseEstateAccount(tx, s.buyer, BUYER_PHONE);
  await disable(tx, s.buyer);
};
const eraseSeller = async (tx: never, s: Setup) => {
  await eraseRevealsAccount(tx, s.seller, SELLER_PHONE);
  await eraseEstateAccount(tx, s.seller, SELLER_PHONE);
  await disable(tx, s.seller);
};
const TAKE_DOWN = { resolution: 'actioned', takeDownReason: 'Abusive text' } as const;
const REPORT = { reason: 'abusive', note: 'my private words' } as const;

const RACES: Record<string, Race> = {
  'a response lands while the buyer deletes their account': {
    holds: (s) => holdAccount(s.buyer),
    act: (s) =>
      new RequirementsRepository(s.db).respond(
        {
          requirementId: s.unanswered,
          responderUserId: s.seller,
          listingId: null,
          message: 'Hello',
        },
        (tx) =>
          tx.execute(
            `insert into notifications.notifications (user_id, kind, title, body) values ('${s.buyer}', 'requirement_response', 'T', 'B')`,
          ),
      ),
    deletes: eraseBuyer,
    after: { outcome: 'gone' },
  },
  'a response lands while its writer deletes their account': {
    holds: (s) => holdAccount(s.seller),
    act: (s) =>
      new RequirementsRepository(s.db).respond({
        requirementId: s.unanswered,
        responderUserId: s.seller,
        listingId: null,
        message: 'Hello',
      }),
    deletes: eraseSeller,
    after: { outcome: 'gone' },
  },
  'a reported requirement is taken down while the buyer deletes it': {
    reported: (s) => ['requirement_id', s.answered, s.seller],
    holds: (s) => `select 1 from estate.buyer_requirements where id = '${s.answered}' for update`,
    act: (s) =>
      new RequirementReportsRepository(s.db).resolve({
        ...TAKE_DOWN,
        subjectId: s.answered,
        resolvedBy: s.staff,
      }),
    deletes: (tx, s) => new RequirementsRepository(tx).deleteOwned(s.answered, s.buyer),
    after: 0,
  },
  'a reported requirement is taken down, telling its buyer, while the buyer deletes their account': {
    reported: (s) => ['requirement_id', s.answered, s.seller],
    holds: (s) => holdAccount(s.buyer),
    act: (s) =>
      new RequirementReportsRepository(
        s.db,
        new NotificationsService(new NotificationsRepository()),
      ).resolve({
        ...TAKE_DOWN,
        subjectId: s.answered,
        resolvedBy: s.staff,
      }),
    deletes: eraseBuyer,
    after: 0,
  },
  'a reported response is taken down while its writer deletes their account': {
    reported: (s) => ['response_id', s.response, s.buyer],
    holds: (s) =>
      `select 1 from estate.requirement_responses where id = '${s.response}' for update`,
    act: (s) =>
      new ResponseReportsRepository(s.db).resolve({
        ...TAKE_DOWN,
        subjectId: s.response,
        resolvedBy: s.staff,
      }),
    deletes: eraseSeller,
    after: 0,
  },
  'a reported response is taken down while the buyer deletes their account': {
    reported: (s) => ['response_id', s.response, s.buyer],
    holds: (s) =>
      `select 1 from estate.requirement_responses where id = '${s.response}' for update`,
    act: (s) =>
      new ResponseReportsRepository(s.db).resolve({
        ...TAKE_DOWN,
        subjectId: s.response,
        resolvedBy: s.staff,
      }),
    deletes: eraseBuyer,
    after: 0,
  },
  'a requirement is reported while its buyer deletes it': {
    holds: (s) => `select 1 from estate.buyer_requirements where id = '${s.answered}' for update`,
    act: (s) =>
      new RequirementReportsRepository(s.db).report({
        ...REPORT,
        code: s.answered,
        reporterUserId: s.seller,
      }),
    deletes: (tx, s) => new RequirementsRepository(tx).deleteOwned(s.answered, s.buyer),
    after: 'not_found',
  },
  'a requirement is reported while the reporter deletes their account': {
    holds: (s) => holdAccount(s.seller),
    act: (s) =>
      new RequirementReportsRepository(s.db).report({
        ...REPORT,
        code: s.answered,
        reporterUserId: s.seller,
      }),
    deletes: eraseSeller,
    after: 'not_found',
  },
  'a response is reported while the reporter deletes their account': {
    holds: (s) => holdAccount(s.buyer),
    act: (s) =>
      new ResponseReportsRepository(s.db).report({
        ...REPORT,
        code: s.response,
        reporterUserId: s.buyer,
      }),
    deletes: eraseBuyer,
    after: 'not_found',
  },
  'a lead is reported while the reporter deletes their account': {
    holds: (s) => holdAccount(s.seller),
    act: (s) =>
      new RevealsRepository(s.db).insertLeadReport({
        ...REPORT,
        leadId: s.reveal,
        kind: 'reveal',
        reporterUserId: s.seller,
      }),
    deletes: eraseSeller,
    after: 'not_found',
  },
};

for (const [name, race] of Object.entries(RACES)) {
  test(
    `neither side fails, and nothing is left, when ${name}`,
    { skip: needsPostgresServer },
    async (t) => {
      const s = await setup(t);
      if (race.reported) {
        const [column, id, reporter] = race.reported(s);
        await s.pool.query(
          `insert into estate.requirement_reports (${column}, reporter_user_id, reason) values ($1, $2, 'abusive')`,
          [id, reporter],
        );
      }

      let during!: Promise<unknown>;
      const deletion = s.db.transaction(async (tx) => {
        await tx.execute(race.holds(s));
        during = race.act(s);
        during.catch(() => undefined);
        for (let tries = 0; tries < 50; tries += 1) {
          const waiting = await s.pool.query(
            `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          if (waiting.rowCount) break;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        await race.deletes(tx as never, s);
      });

      // `during` exists only once the deletion has run.
      const [deleted] = await Promise.allSettled([deletion]);
      const [acted] = await Promise.allSettled([during]);
      assert.deepEqual(acted, { status: 'fulfilled', value: race.after });
      assert.equal(deleted.status, 'fulfilled');
      const left = await s.pool.query(
        `select id from estate.requirement_reports union all select id from reveals.lead_reports
       union all select id from notifications.notifications
       union all select id from estate.requirement_responses where message = 'Hello'`,
      );
      assert.equal(left.rowCount, 0);
    },
  );
}
