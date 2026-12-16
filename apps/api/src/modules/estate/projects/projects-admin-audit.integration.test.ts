import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { ProjectsRepository } from './projects.repository.js';
import { ProjectsService } from './projects.service.js';

/**
 * Staff decisions on projects reach the audit log with what they changed:
 * taking down a live project reads differently from turning down a submission,
 * and a decision that changed nothing writes nothing.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const builderUser = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000777') returning id`,
    )
  ).rows[0]!.id;
  const builderId = (
    await pg.query<{ id: string }>(
      `insert into estate.builders (slug, name, managed_by_user_id) values ('acme-homes', 'Acme Homes', $1) returning id`,
      [builderUser],
    )
  ).rows[0]!.id;
  const project = async (code: string, status: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
           name, locality_public, city, state, rera_number, rera_state)
         values ($1, $2, $3, $4, 'ready', 'Sky Gardens', 'Vidyanagar', 'Hubballi', 'Karnataka', 'PRM/KA/RERA/1', 'Karnataka')
         returning id`,
        [code, builderId, builderUser, status],
      )
    ).rows[0]!.id;

  const audits: { action: string; subjectId: string; detail?: Record<string, unknown> }[] = [];
  const service = new ProjectsService(
    new ProjectsRepository(db as never),
    {} as never,
    async () => true,
    undefined,
    {
      record: async (entry) =>
        void audits.push({
          action: entry.action,
          subjectId: entry.subjectId,
          detail: entry.detail,
        }),
    },
  );
  const status = async (id: string) =>
    (await pg.query<{ status: string }>(`select status from estate.projects where id = $1`, [id]))
      .rows[0]!.status;

  return { service, audits, project, status };
}

test('taking down a live project and turning down a submission are told apart', async () => {
  const { service, audits, project, status } = await setup();
  const live = await project('PRJ-2026-000001', 'published');
  const submitted = await project('PRJ-2026-000002', 'pending_review');

  await service
    .moderate(live, { decision: 'reject', reviewerFeedback: 'Duplicate' }, 'admin-1')
    .catch(() => undefined);
  await service
    .moderate(submitted, { decision: 'reject', reviewerFeedback: 'Duplicate' }, 'admin-1')
    .catch(() => undefined);

  assert.equal(await status(live), 'archived');
  assert.equal(await status(submitted), 'archived');
  assert.deepEqual(audits, [
    {
      action: 'project.taken_down',
      subjectId: 'PRJ-2026-000001',
      detail: { previousStatus: 'published', reviewerFeedback: 'Duplicate' },
    },
    {
      action: 'project.taken_down',
      subjectId: 'PRJ-2026-000002',
      detail: { previousStatus: 'pending_review', reviewerFeedback: 'Duplicate' },
    },
  ]);
});

test('a decision on a project that is not in review changes nothing and logs nothing', async () => {
  const { service, audits, project, status } = await setup();
  const draft = await project('PRJ-2026-000003', 'draft');

  await assert.rejects(
    () => service.moderate(draft, { decision: 'approve' }, 'admin-1'),
    /No project in review/,
  );

  assert.equal(await status(draft), 'draft');
  assert.deepEqual(audits, []);
});
