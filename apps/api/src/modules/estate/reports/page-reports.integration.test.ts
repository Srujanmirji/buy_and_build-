import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { PageReportsRepository } from './page-reports.repository.js';
import { PageReportsService } from './page-reports.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** Project and builder reports against real migrations, where one-open-report-per-person lives. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000140;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [
      `+91${(phone += 1)}`,
    ])).rows[0]!.id;

  const rep = await user();
  const builderId = (await pg.query<{ id: string }>(
    `insert into estate.builders (slug, name, managed_by_user_id) values ('sky-homes', 'Sky Homes', $1) returning id`,
    [rep],
  )).rows[0]!.id;
  const projectId = (await pg.query<{ id: string }>(
    `insert into estate.projects
       (project_code, builder_id, posted_by_user_id, status, construction_status, name, locality_public, city, state)
     values ('PRJ-2026-000001', $1, $2, 'published', 'ready', 'Sky Gardens', 'Vidyanagar', 'Hubballi', 'Karnataka')
     returning id`,
    [builderId, rep],
  )).rows[0]!.id;

  const audit: { action: string; subjectId: string }[] = [];
  const reports = new PageReportsService(new PageReportsRepository(db as never), {
    record: async (entry) => {
      audit.push(entry);
    },
  });
  return { user, rep, builderId, projectId, reports, audit };
}

test('a project report is received once per person, and staff close it', async () => {
  const { user, projectId, reports, audit } = await setup();
  const buyer = await user();
  const admin = await user();

  const first = await reports.report('project', 'PRJ-2026-000001', buyer, { reason: 'not_genuine', note: '  fake RERA  ' });
  assert.equal(first.status, 'received');
  const again = await reports.report('project', 'PRJ-2026-000001', buyer, { reason: 'wrong_info' });
  assert.equal(again.status, 'already_reported', 'reporting again changes nothing');

  const [open] = await reports.openReports();
  assert.ok(open);
  assert.equal(open.subjectType, 'project');
  assert.equal(open.code, 'PRJ-2026-000001');
  assert.equal(open.openReports, 1);
  assert.deepEqual(open.reasons, { wrong_info: 0, not_genuine: 1, abusive: 0 });
  assert.deepEqual(open.notes, ['fake RERA']);

  const result = await reports.resolve({ subjectType: 'project', subjectId: projectId, decision: 'actioned' }, admin);
  assert.equal(result.reportsClosed, 1);
  assert.deepEqual(await reports.openReports(), []);
  assert.equal(audit[0]?.action, 'project.reports_actioned');
  await assert.rejects(
    reports.resolve({ subjectType: 'project', subjectId: projectId, decision: 'dismiss' }, admin),
    { code: 'NO_OPEN_REPORTS' },
  );

  // Once resolved, the same person may report it again.
  assert.equal((await reports.report('project', 'PRJ-2026-000001', buyer, { reason: 'abusive' })).status, 'received');
});

test('a builder can be reported, but not by its own representative, and unknown pages are 404', async () => {
  const { user, rep, builderId, reports } = await setup();
  const buyer = await user();

  assert.equal((await reports.report('builder', 'sky-homes', buyer, { reason: 'abusive' })).status, 'received');
  await assert.rejects(reports.report('builder', 'sky-homes', rep, { reason: 'abusive' }), {
    code: 'CANNOT_REPORT_OWN_PAGE',
  });
  await assert.rejects(reports.report('builder', 'nobody', buyer, { reason: 'abusive' }), { code: 'BUILDER_NOT_FOUND' });
  await assert.rejects(reports.report('project', 'PRJ-NOPE', buyer, { reason: 'abusive' }), { code: 'PROJECT_NOT_FOUND' });

  const [open] = await reports.openReports();
  assert.equal(open?.subjectType, 'builder');
  assert.equal(open?.subjectId, builderId);
  assert.equal(open?.name, 'Sky Homes');
});
