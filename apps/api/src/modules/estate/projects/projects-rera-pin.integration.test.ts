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
 * "RERA verified" is a claim about one number on one state's register. A
 * builder who changes either loses it, and staff cannot give it to a number
 * other than the one they say they checked.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const NUMBER = 'PRM/KA/RERA/1251/309/PR/221018/005324';
const CHECKED = { isVerified: true, reraNumber: NUMBER, reraState: 'Karnataka' };

async function setup(
  rera: { number: string | null; state: string | null } = { number: NUMBER, state: 'Karnataka' },
) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const userId = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000778') returning id`,
    )
  ).rows[0]!.id;
  const builderId = (
    await pg.query<{ id: string }>(
      `insert into estate.builders (slug, name, managed_by_user_id) values ('acme-homes', 'Acme Homes', $1) returning id`,
      [userId],
    )
  ).rows[0]!.id;
  // Sent back for changes: the state in which a builder can edit a project staff have already checked.
  const projectId = (
    await pg.query<{ id: string }>(
      `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
         name, locality_public, city, state, rera_number, rera_state)
       values ('PRJ-2026-000001', $1, $2, 'changes_required', 'ready', 'Sky Gardens', 'Vidyanagar', 'Hubballi', 'Karnataka', $3, $4)
       returning id`,
      [builderId, userId, rera.number, rera.state],
    )
  ).rows[0]!.id;

  const audits: string[] = [];
  const service = new ProjectsService(
    new ProjectsRepository(db as never),
    {} as never,
    async () => true,
    undefined,
    {
      record: async (entry) => void audits.push(entry.action),
    },
  );
  const edit = (changes: {
    reraNumber?: string | null;
    reraState?: string | null;
    description?: string;
  }) =>
    service.update(projectId, userId, {
      name: 'Sky Gardens',
      constructionStatus: 'ready',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      reraNumber: rera.number,
      reraState: rera.state,
      ...changes,
    });
  const verify = (body: Parameters<typeof service.setReraVerified>[1]) =>
    service.setReraVerified(projectId, body, 'admin-1');
  const isVerified = async () =>
    (
      await pg.query<{ verified: boolean }>(
        `select rera_verified_at is not null as verified from estate.projects where id = $1`,
        [projectId],
      )
    ).rows[0]!.verified;

  return { audits, edit, verify, isVerified };
}

test('a builder who changes the number or the state loses the mark', async () => {
  for (const change of [
    { reraNumber: 'PRM/KA/RERA/OTHER' },
    { reraState: 'Goa' },
    { reraNumber: null },
    { reraState: null },
  ]) {
    const { edit, verify, isVerified } = await setup();
    await verify(CHECKED);
    assert.equal(await isVerified(), true);

    assert.equal((await edit(change)).isReraVerified, false, JSON.stringify(change));
    assert.equal(await isVerified(), false, JSON.stringify(change));
  }
});

test('an edit that leaves the registration alone keeps the mark', async () => {
  const { edit, verify, isVerified } = await setup();
  await verify(CHECKED);

  // The form sends the number back with every save; case and spaces are not a change.
  await edit({ description: 'Two towers by the lake.', reraNumber: ` ${NUMBER.toLowerCase()} ` });

  assert.equal(await isVerified(), true);
});

test('staff cannot verify a number or a state that is no longer on the project', async () => {
  for (const stale of [
    { reraNumber: 'PRM/KA/RERA/OLD' },
    { reraState: 'Goa' },
    { reraState: null },
  ]) {
    const { audits, verify, isVerified } = await setup();

    await assert.rejects(
      () => verify({ ...CHECKED, ...stale }),
      (error: { code?: string; status?: number }) => error.code === 'RERA_NUMBER_CHANGED',
      JSON.stringify(stale),
    );

    assert.equal(await isVerified(), false);
    assert.deepEqual(audits, []);
  }
});

test('a number with no state on file can be verified as such, and not as another state’s', async () => {
  const { verify, isVerified } = await setup({ number: NUMBER, state: null });

  await assert.rejects(() => verify(CHECKED), /Reload and check again/);
  assert.equal(await isVerified(), false);

  await verify({ isVerified: true, reraNumber: NUMBER, reraState: null });
  assert.equal(await isVerified(), true);
});

test('the mark can be taken back without naming a number', async () => {
  const { audits, verify, isVerified } = await setup();
  await verify(CHECKED);
  await verify({ isVerified: false });

  assert.equal(await isVerified(), false);
  assert.deepEqual(audits, ['project.rera_verified', 'project.rera_unverified']);
});
