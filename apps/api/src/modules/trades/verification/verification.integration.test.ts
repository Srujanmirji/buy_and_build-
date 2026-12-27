import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import sharp from 'sharp';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { randomBytes } from 'node:crypto';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { ProfessionalsService } from '../professionals/professionals.service.js';
import { TradesRepository } from '../trades.repository.js';
import { TradesService } from '../trades.service.js';
import { ServicesRepository } from '../work/services.repository.js';
import { ServicesService } from '../work/services.service.js';
import { VerificationService } from './verification.service.js';

/** S5: owners send evidence for each check, our team decides, and the badge follows. */
const migrationsFolder = fileURLToPath(new URL('../../../../db/migrations', import.meta.url));
const track = closeAfterEach();
const PDF = Buffer.from('%PDF-1.4 evidence');

// PANs are sealed under this; a real deployment sets its own.
process.env.IDENTITY_NUMBER_KEY = randomBytes(32).toString('base64');

async function setup(category = 'plumbers', { auditFails = false } = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [owner, stranger, admin] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, role) values
        ('+919800009301','buyer'),('+919800009302','buyer'),('+919800009303','admin') returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string];
  const providerId = (
    await pg.query<{ id: string }>(
      `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,published_at)
       values ('SRV-CHECKS',$1,'Local repairs',$2,'Hubballi','Vidyanagar','published',now()) returning id`,
      [owner, category],
    )
  ).rows[0]!.id;

  const folder = await mkdtemp(join(tmpdir(), 'checks-'));
  const storage = new StorageService(folder);
  const audits: { action: string; subjectId: string; detail?: unknown }[] = [];
  const store = new ServicesRepository(db as never);
  const services = new ServicesService(store, undefined, {
    record: async (e) => void audits.push(e),
  });
  const checks = new VerificationService(store, storage, {
    record: async (e) => void audits.push(e),
    recordBefore: async (e) => {
      if (auditFails) throw new Error('audit table unavailable');
      audits.push(e);
    },
  });
  const professionals = new ProfessionalsService(store, services, storage);

  const send = (
    kind: string,
    reference: string,
    who = owner,
    bytes = PDF,
    type = 'application/pdf',
  ) => checks.upload(who, providerId, kind, reference, bytes, type, 'evidence.pdf');
  /** Decides on the file as it stands now, the way an admin who just opened it would. */
  const seen = async (kind: string) =>
    (await checks.forReview(providerId)).checks.find((c) => c.kind === kind)?.uploadedAt ??
    '2026-01-01T00:00:00.000Z';
  const approve = async (kind: string) =>
    checks.decide(admin, providerId, kind, { status: 'approved', uploadedAt: await seen(kind) });
  const badge = async () =>
    (
      await pg.query<{ is_verified: boolean }>(
        `select is_verified from trades.providers where id = $1`,
        [providerId],
      )
    ).rows[0]!.is_verified;
  const rows = async () =>
    (
      await pg.query(`select * from trades.provider_verification_checks where provider_id = $1`, [
        providerId,
      ])
    ).rows;
  const files = async () => (await readdir(join(folder, 'kyc')).catch(() => [])).length;

  return {
    pg,
    db,
    seen,
    owner,
    stranger,
    admin,
    providerId,
    checks,
    services,
    professionals,
    audits,
    send,
    approve,
    badge,
    rows,
    files,
    folder,
    storage,
  };
}

test('approving identity and a GSTIN sets the badge; replacing a file takes it away', async () => {
  const t = await setup();
  await t.send('identity', 'abcde1234f');
  await t.send('gstin', '29ABCDE1234F1Z5');

  await t.approve('identity');
  assert.equal(await t.badge(), false, 'identity alone is not enough');
  await t.approve('gstin');
  assert.equal(await t.badge(), true);

  const replaced = await t.send('gstin', '29ABCDE1234F1Z5');
  assert.equal(replaced.status, 'pending');
  assert.equal(await t.badge(), false, 'a new file is checked again before it counts');
  assert.equal(await t.files(), 2, 'the replaced file is removed');
});

test('a rejection needs a note, which the owner sees, and clears the badge', async () => {
  const t = await setup();
  await t.send('identity', 'ABCDE1234F');
  await t.send('trade_licence', 'HDMC/TL/2024/1182');
  await t.approve('identity');
  await t.approve('trade_licence');
  assert.equal(await t.badge(), true);

  await assert.rejects(
    t.checks.decide(t.admin, t.providerId, 'trade_licence', {
      status: 'rejected',
      note: 'too short',
      uploadedAt: await t.seen('trade_licence'),
    }),
    { code: 'REVIEW_NOTE_REQUIRED' },
  );
  await t.checks.decide(t.admin, t.providerId, 'trade_licence', {
    status: 'rejected',
    note: 'The licence has expired. Send the renewed one.',
    uploadedAt: await t.seen('trade_licence'),
  });

  assert.equal(await t.badge(), false);
  const mine = await t.checks.mine(t.owner, t.providerId);
  const licence = mine.checks.find((c) => c.kind === 'trade_licence');
  assert.equal(licence?.status, 'rejected');
  assert.equal(licence?.reviewerNote, 'The licence has expired. Send the renewed one.');
  assert.deepEqual(
    t.audits.map((a) => a.action),
    ['provider.check_approved', 'provider.check_approved', 'provider.check_rejected'],
  );
});

test('a check with no file on it cannot be approved', async () => {
  const t = await setup();

  await assert.rejects(t.approve('identity'), { code: 'NO_FILE_TO_CHECK' });
  assert.equal(await t.badge(), false);
});

test('a GSTIN in the wrong shape writes nothing and stores no file', async () => {
  const t = await setup();

  await assert.rejects(t.send('gstin', '29ABCDE1234F1Y5'), { code: 'INVALID_REFERENCE' });

  assert.equal((await t.rows()).length, 0);
  assert.equal(await t.files(), 0);
});

test('an Aadhaar upload is refused', async () => {
  const t = await setup();

  await assert.rejects(t.send('aadhaar', '123412341234'), { code: 'UNKNOWN_CHECK_KIND' });
  assert.equal(await t.files(), 0);
});

test('a file stored before a failed write is removed', async () => {
  const t = await setup();
  // Break the table, so the write fails after the file is already saved.
  await t.pg.exec(
    `alter table trades.provider_verification_checks add constraint no_rows check (false)`,
  );

  await assert.rejects(t.send('identity', 'ABCDE1234F'));
  assert.equal(await t.files(), 0);
});

test('only the owner can send evidence or see the list', async () => {
  const t = await setup();

  await assert.rejects(t.send('identity', 'ABCDE1234F', t.stranger), { code: 'SERVICE_NOT_FOUND' });
  await assert.rejects(t.checks.mine(t.stranger, t.providerId), { code: 'SERVICE_NOT_FOUND' });
});

test('the file is served to its owner and our team only', async () => {
  const t = await setup();
  await t.send('identity', 'ABCDE1234F');

  const own = await t.checks.file({ id: t.owner, staffRoles: [] }, t.providerId, 'identity');
  assert.equal(own.contentType, 'application/pdf');
  assert.equal(own.fileName, 'evidence.pdf');
  own.stream.destroy();
  const admins = await t.checks.file({ id: t.admin, staffRoles: ['head_admin'] }, t.providerId, 'identity');
  admins.stream.destroy();
  await assert.rejects(t.checks.file({ id: t.stranger, staffRoles: [] }, t.providerId, 'identity'), {
    code: 'CHECK_NOT_FOUND',
  });
  await assert.rejects(t.checks.file({ id: t.owner, staffRoles: [] }, t.providerId, 'gstin'), {
    code: 'CHECK_NOT_FOUND',
  });
});

test('an architect is asked for four checks and a plumber for three', async () => {
  const architect = await setup('architects');
  const plumber = await setup('plumbers');

  assert.equal(
    (await architect.checks.mine(architect.owner, architect.providerId)).kinds.length,
    4,
  );
  assert.equal((await plumber.checks.mine(plumber.owner, plumber.providerId)).kinds.length, 3);
});

test('adding Architect to an expert’s types clears the badge until the Council of Architecture check is approved', async () => {
  const t = await setup('expert_advisory');
  const profile = (expertTypes: string[]) =>
    t.professionals.saveProfile(t.owner, t.providerId, {
      isExpert: true,
      expertTypes,
      specializations: [],
      languages: [],
      headline: 'Plans and approvals',
      credentials: '',
    } as never);
  await profile(['Civil Engineer']);
  await t.send('identity', 'ABCDE1234F');
  await t.send('gstin', '29ABCDE1234F1Z5');
  await t.approve('identity');
  await t.approve('gstin');
  assert.equal(await t.badge(), true);

  await profile(['Civil Engineer', 'Architect']);
  assert.equal(await t.badge(), false);

  await t.send('coa', 'CA/2010/12345');
  await t.approve('coa');
  assert.equal(await t.badge(), true);
});

test('the team’s review no longer sets the badge, whatever it sends', async () => {
  const t = await setup();

  await t.services.reviewProvider(t.admin, t.providerId, {
    status: 'published',
    isVerified: true,
    reason: 'Looked at the photos',
  });

  assert.equal(await t.badge(), false);
});

test('our team sees the PAN masked, whole only on purpose; the public profile never sees it', async () => {
  const t = await setup();
  await t.send('identity', 'ABCDE1234F');
  await t.approve('identity');

  const review = await t.checks.forReview(t.providerId);
  assert.equal(review.checks[0]?.reference, '••••••234F');
  assert.equal(await t.checks.revealReference(t.admin, t.providerId), 'ABCDE1234F');
  const trades = new TradesService(
    new TradesRepository(t.db as never),
    new NotificationsService(new NotificationsRepository()),
  );
  const profile = JSON.stringify(await trades.findPublic('SRV-CHECKS'));
  assert.equal(profile.includes('ABCDE1234F'), false);
  assert.equal(profile.includes('evidence.pdf'), false);
});

test('an approval is refused when the owner has sent a new file since the admin opened it', async () => {
  const t = await setup();
  await t.send('identity', 'ABCDE1234F');
  await t.send('gstin', '29ABCDE1234F1Z5');
  await t.approve('identity');
  const looked = await t.seen('gstin');
  await new Promise((resolve) => setTimeout(resolve, 5));
  await t.send('gstin', '29ABCDE1234F1Z5');

  await assert.rejects(
    t.checks.decide(t.admin, t.providerId, 'gstin', { status: 'approved', uploadedAt: looked }),
    { code: 'CHECK_CHANGED' },
  );
  assert.equal(await t.badge(), false);
});

test('an upload that finds the business unlisted under the lock stores nothing', async () => {
  const t = await setup();
  // Unlisted after the owner check but before the write, as account erasure does.
  const store = new ServicesRepository(t.db as never);
  const transaction = store.transaction.bind(store);
  store.transaction = async (fn) => {
    await t.pg.query(`update trades.providers set status = 'archived' where id = $1`, [
      t.providerId,
    ]);
    return transaction(fn);
  };
  const racing = new VerificationService(store, t.storage);

  await assert.rejects(
    racing.upload(
      t.owner,
      t.providerId,
      'identity',
      'ABCDE1234F',
      PDF,
      'application/pdf',
      'pan.pdf',
    ),
    { code: 'SERVICE_NOT_FOUND' },
  );
  assert.equal((await t.rows()).length, 0);
  assert.equal(await t.files(), 0);
});

test('the team’s review is audited without the badge field it ignores', async () => {
  const t = await setup();

  await t.services.reviewProvider(t.admin, t.providerId, {
    status: 'published',
    isVerified: true,
    reason: 'Looked at the photos',
  });

  const entry = t.audits.find((a) => a.action === 'service.provider_reviewed') as
    { detail: Record<string, unknown> } | undefined;
  assert.deepEqual(entry?.detail, { status: 'published', reason: 'Looked at the photos' });
});

test('a PAN sent as identity evidence is kept sealed; the owner and the list see its last four', async () => {
  const t = await setup();
  await t.send('identity', 'abcde1234f');
  await t.send('gstin', '29PQRST9876Z1Z5');

  const identity = ((await t.rows()) as Record<string, unknown>[]).find(
    (row) => row.kind === 'identity',
  )!;
  assert.equal(identity.reference, null);
  assert.equal(identity.reference_last4, '234F');
  assert.match(String(identity.reference_enc), /^v1:/);
  assert.ok(!JSON.stringify(await t.rows()).includes('ABCDE1234F'));

  const mine = await t.checks.mine(t.owner, t.providerId);
  assert.equal(mine.checks.find((c) => c.kind === 'identity')?.reference, '••••••234F');
  // A GSTIN is a public business number, shown as it is.
  assert.equal(mine.checks.find((c) => c.kind === 'gstin')?.reference, '29PQRST9876Z1Z5');
  const queued = await t.checks.forReview(t.providerId);
  assert.ok(!JSON.stringify(queued).includes('ABCDE1234F'));
});

test('an admin sees the full PAN only on purpose, and only once that is logged', async () => {
  const t = await setup();
  await t.send('identity', 'abcde1234f');

  assert.equal(await t.checks.revealReference(t.admin, t.providerId), 'ABCDE1234F');
  const viewed = t.audits.find((a) => a.action === 'provider.check_reference_viewed');
  assert.ok(viewed);
  assert.ok(!JSON.stringify(viewed).includes('ABCDE1234F'));

  const failing = await setup('plumbers', { auditFails: true });
  await failing.send('identity', 'abcde1234f');
  await assert.rejects(failing.checks.revealReference(failing.admin, failing.providerId), {
    code: 'AUDIT_UNAVAILABLE',
  });
});

test('an admin opening evidence is logged first; no log, no file', async () => {
  const t = await setup();
  await t.send('identity', 'abcde1234f');

  await t.checks.file({ id: t.admin, staffRoles: ['head_admin'] }, t.providerId, 'identity');
  assert.ok(t.audits.some((a) => a.action === 'provider.check_file_viewed'));

  const failing = await setup('plumbers', { auditFails: true });
  await failing.send('identity', 'abcde1234f');
  await assert.rejects(
    failing.checks.file({ id: failing.admin, staffRoles: ['head_admin'] }, failing.providerId, 'identity'),
    {
      code: 'AUDIT_UNAVAILABLE',
    },
  );
  // The owner looking at their own file is not an access to log.
  await failing.checks.file({ id: failing.owner, staffRoles: [] }, failing.providerId, 'identity');
});

test('evidence sent before sealing still shows masked, and can still be revealed', async () => {
  const t = await setup();
  await t.pg.query(
    `insert into trades.provider_verification_checks (provider_id, kind, reference, storage_key, file_name)
     values ($1, 'identity', 'PQRST9876Z', 'kyc/old', 'old.pdf')`,
    [t.providerId],
  );

  const mine = await t.checks.mine(t.owner, t.providerId);
  assert.equal(mine.checks[0]?.reference, '••••••876Z');
  assert.equal(await t.checks.revealReference(t.admin, t.providerId), 'PQRST9876Z');
});

test('a plain PAN beside an older sealed one is the newer, for the list and the reveal', async () => {
  const t = await setup();
  await t.send('identity', 'abcde1234f');
  // The previous release, during a deploy, overwrote it with a corrected PAN.
  await t.pg.query(
    `update trades.provider_verification_checks set reference = 'PQRST9876Z' where kind = 'identity'`,
  );

  const mine = await t.checks.mine(t.owner, t.providerId);
  assert.equal(mine.checks[0]?.reference, '••••••876Z');
  assert.equal(await t.checks.revealReference(t.admin, t.providerId), 'PQRST9876Z');
});

test('a PAN sealed through an upper-case id in the address still opens by the id as stored', async () => {
  const t = await setup();
  await t.checks.upload(
    t.owner,
    t.providerId.toUpperCase(),
    'identity',
    'abcde1234f',
    PDF,
    'application/pdf',
    'pan.pdf',
  );

  assert.equal(await t.checks.revealReference(t.admin, t.providerId), 'ABCDE1234F');
  assert.equal(await t.checks.revealReference(t.admin, t.providerId.toUpperCase()), 'ABCDE1234F');
});

test('a verifier opens evidence, logged, and decides it; never their own', async () => {
  const t = await setup();
  await t.send('identity', 'ABCDE1234F');
  const uploadedAt = await t.seen('identity');
  const decide = (reviewer: string, role: 'verifier') =>
    t.checks.decide(reviewer, t.providerId, 'identity', { status: 'approved', uploadedAt }, [role]);

  await t.checks.file({ id: t.stranger, staffRoles: ['verifier'] }, t.providerId, 'identity');
  assert.equal(t.audits.at(-1)?.action, 'provider.check_file_viewed');

  await assert.rejects(decide(t.owner, 'verifier'), { code: 'CANNOT_REVIEW_OWN' });
  assert.equal((await t.checks.forReview(t.providerId)).checks[0]?.status, 'pending');

  await decide(t.stranger, 'verifier');
  assert.equal((await t.checks.forReview(t.providerId)).checks[0]?.status, 'approved');
});


test('photographed evidence is stored without its hidden data', async () => {
  const t = await setup();
  const MARK = 'GPS 15.3647N 75.1240E';
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#a83' } })
    .withMetadata({ exif: { IFD0: { ImageDescription: MARK } } })
    .jpeg()
    .toBuffer();
  assert.equal(photo.includes(MARK), true);

  await t.send('gstin', '29ABCDE1234F1Z5', t.owner, photo, 'image/jpeg');

  const [name] = await readdir(join(t.folder, 'kyc'));
  assert.equal((await readFile(join(t.folder, 'kyc', name!))).includes(MARK), false);
});
