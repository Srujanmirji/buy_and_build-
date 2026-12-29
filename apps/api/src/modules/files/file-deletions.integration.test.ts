import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import sharp from 'sharp';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { StorageService } from '../../platform/storage/storage.service.js';
import { EstateRepository } from '../estate/listings/listings.repository.js';
import { ListingDocumentsRepository } from '../estate/documents/listing-documents.repository.js';
import { IdentityRepository } from '../identity/identity.repository.js';
import { AgentApplicationsRepository } from '../referral/agent-applications.repository.js';
import { SellerRepository } from '../seller/seller.repository.js';
import { portfolioImageUrl } from '../trades/professionals/portfolio-image.js';
import { ProfessionalsService } from '../trades/professionals/professionals.service.js';
import { VerificationRepository } from '../trades/verification/verification.repository.js';
import { ServicesRepository } from '../trades/work/services.repository.js';
import {
  FAILURES_BEFORE_STOP,
  oneAtATime,
  queueFileDeletion,
  sweepFileDeletions,
} from './file-deletions.js';

/** Private files whose row is gone are remembered until storage has deleted them. */
const migrationsFolder = fileURLToPath(new URL('../../../db/migrations', import.meta.url));
const track = closeAfterEach();
const key = (folder: string, extension = 'pdf') => `${folder}/${randomUUID()}.${extension}`;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const one = async (query: string, values: unknown[]) =>
    (await pg.query<{ id: string }>(`${query} returning id`, values)).rows[0]!.id;
  const userId = await one(`insert into identity.users (phone) values ($1)`, ['+919800000001']);
  const queued = async () =>
    (await pg.query<{ storage_key: string }>(`select storage_key from files.file_deletions`)).rows
      .map((row) => row.storage_key)
      .sort();
  return { pg, db: db as never, one, userId, queued };
}

test('replacing or removing a seller document queues the old file', async () => {
  const x = await setup();
  const applicationId = await x.one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'SA-1')`,
    [x.userId],
  );
  const sellers = new SellerRepository(x.db);
  const save = (storageKey: string) =>
    sellers.saveDocument({
      userId: x.userId,
      applicationId,
      kind: 'pan',
      storageKey,
      contentType: 'application/pdf',
      sizeBytes: 10,
      originalName: 'pan.pdf',
    });
  const [first, second] = [key('kyc'), key('kyc')];

  await save(first);
  assert.deepEqual(await x.queued(), []);
  const { document } = await save(second);
  assert.deepEqual(await x.queued(), [first]);
  await sellers.removeDocument(document!.id);
  assert.deepEqual(await x.queued(), [first, second].sort());
});

test('replacing or removing an agent document queues the old file', async () => {
  const x = await setup();
  const applicationId = await x.one(
    `insert into identity.agent_applications (user_id, reference_number, agent_type) values ($1, 'AA-1', $2)`,
    [x.userId, 'independent_agent'],
  );
  const agents = new AgentApplicationsRepository(x.db);
  const save = (storageKey: string) =>
    agents.saveDocument({
      userId: x.userId,
      applicationId,
      kind: 'pan',
      storageKey,
      contentType: 'application/pdf',
      sizeBytes: 10,
      originalName: 'pan.pdf',
    });
  const [first, second] = [key('kyc'), key('kyc')];

  await save(first);
  assert.deepEqual(await x.queued(), []);
  const { document } = await save(second);
  assert.deepEqual(await x.queued(), [first]);
  assert.equal(await agents.removeDocument(document!.id), second);
  assert.deepEqual(await x.queued(), [first, second].sort());
});

test('deleting a listing queues its photos, video and property papers', async () => {
  const x = await setup();
  const listingId = await x.one(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
       locality_public, city, state, property_type, bedrooms, relationship, monthly_rent_paise)
     values ('PROP-2026-000001', $1, 'rent', 'published', '2 BHK', 'Vidyanagar', 'Hubballi',
       'Karnataka', 'apartment', 2, 'owner', 1500000)`,
    [x.userId],
  );
  const [photo, deed] = [key('listings', 'jpg'), key('listings')];
  await x.pg.query(
    `insert into estate.listing_media (listing_id, kind, url, storage_key) values ($1, 'photo', '/p', $2)`,
    [listingId, photo],
  );
  await new ListingDocumentsRepository(x.db).put({
    listingId,
    postedByUserId: x.userId,
    kind: 'ownership_proof',
    storageKey: deed,
    sizeBytes: 10,
    fileName: 'deed.pdf',
  });

  await new EstateRepository(x.db).deleteOwned(listingId, x.userId);

  assert.deepEqual(await x.queued(), [photo, deed].sort());
});

test('replacing a property paper or a verification file queues the old one', async () => {
  const x = await setup();
  await x.pg.query(
    `insert into geo.pincodes (pincode, district, state, latitude, longitude, localities)
     values ('580021', 'Dharwad', 'Karnataka', 15.36, 75.12, '{Vidyanagar}') on conflict do nothing`,
  );
  const listingId = await x.one(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title,
       locality_public, city, state, pincode, property_type, bedrooms, relationship, monthly_rent_paise)
     values ('PROP-2026-000001', $1, 'rent', 'published', '2 BHK', 'Vidyanagar', 'Hubballi',
       'Karnataka', '580021', 'apartment', 2, 'owner', 1500000)`,
    [x.userId],
  );
  const providerId = await x.one(
    `insert into trades.providers (listing_code, posted_by_user_id, business_name, category, city, locality, status)
     values ('SRV-1', $1, 'Local repairs', 'plumbers', 'Hubballi', 'Vidyanagar', 'published')`,
    [x.userId],
  );
  const documents = new ListingDocumentsRepository(x.db);
  const paper = (storageKey: string) =>
    documents.put({
      listingId,
      postedByUserId: x.userId,
      kind: 'ownership_proof',
      storageKey,
      sizeBytes: 10,
      fileName: 'deed.pdf',
    });
  const checks = new VerificationRepository(x.db);
  const check = (storageKey: string) =>
    checks.put({
      providerId,
      kind: 'identity',
      reference: null,
      referenceEnc: 'sealed',
      referenceLast4: '234F',
      storageKey,
      fileName: 'pan.pdf',
    });
  const [deed, evidence] = [key('listings'), key('kyc')];

  await paper(deed);
  await check(evidence);
  assert.deepEqual(await x.queued(), []);
  await paper(key('listings'));
  await check(key('kyc'));

  assert.deepEqual(await x.queued(), [deed, evidence].sort());
});

test('a portfolio picture that is replaced or removed is queued', async (t) => {
  const x = await setup();
  const providerId = await x.one(
    `insert into trades.providers (listing_code, posted_by_user_id, business_name, category, city, locality, status)
     values ('SRV-1', $1, 'Local repairs', 'plumbers', 'Hubballi', 'Vidyanagar', 'published')`,
    [x.userId],
  );
  const itemId = await x.one(
    `insert into trades.professional_portfolio (provider_id, title, description, category, year, city)
     values ($1, 'Kitchen', 'Refit', 'plumbing', 2026, 'Hubballi')`,
    [providerId],
  );
  const old = `${randomUUID()}.jpg`;
  await x.pg.query(`update trades.professional_portfolio set image_url = $1 where id = $2`, [
    portfolioImageUrl(itemId, old),
    itemId,
  ]);
  const root = await folder(t);
  const professionals = new ProfessionalsService(
    new ServicesRepository(x.db),
    undefined as never,
    new StorageService(root),
  );
  const jpeg = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#888' } })
    .jpeg()
    .toBuffer();

  const { imageUrl } = await professionals.uploadPortfolioImage(
    x.userId,
    itemId,
    jpeg,
    'image/jpeg',
  );
  assert.deepEqual(await x.queued(), [`professional_portfolio/${old}`]);
  await professionals.removePortfolio(x.userId, itemId);

  const added = `professional_portfolio/${imageUrl.split('/').pop()}`;
  assert.deepEqual(await x.queued(), [`professional_portfolio/${old}`, added].sort());
});

test('account deletion queues every file in the same transaction, or none', async () => {
  const x = await setup();
  const identity = new IdentityRepository(x.db);
  const file = key('listings', 'jpg');

  await assert.rejects(
    identity.eraseAccount(x.userId, async (tx) => {
      await queueFileDeletion(tx, [file]);
      throw new Error('a later eraser failed');
    }),
  );
  assert.deepEqual(await x.queued(), []);

  const applicationId = await x.one(
    `insert into identity.seller_applications (user_id, reference_number) values ($1, 'SA-1')`,
    [x.userId],
  );
  const pan = key('kyc');
  await x.pg.query(
    `insert into identity.seller_application_documents
       (application_id, kind, storage_key, content_type, size_bytes, original_name)
     values ($1, 'pan', $2, 'application/pdf', 10, 'pan.pdf')`,
    [applicationId, pan],
  );

  await identity.eraseAccount(x.userId, async () => [file]);

  assert.deepEqual(await x.queued(), [file, pan].sort());
});

async function folder(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'deletions-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('the sweep deletes what is queued and keeps what will not go', async (t) => {
  const x = await setup();
  const storage = new StorageService(await folder(t));
  const goes = (await storage.save('kyc', Buffer.from('%PDF-1.4 scan'), 'application/pdf')).key;
  const stays = key('kyc');
  await queueFileDeletion(x.db, [goes, stays, 'https://elsewhere/picture.jpg', null]);
  assert.deepEqual(await x.queued(), [goes, stays].sort());
  const failing = {
    removeNow: (storageKey: string) =>
      storageKey === stays
        ? Promise.reject(new Error('R2 is not answering'))
        : storage.removeNow(storageKey),
  };

  const first = await sweepFileDeletions(x.db, failing);

  assert.equal(first.removed, 1);
  assert.deepEqual(
    first.failures.map((failure) => failure.storageKey),
    [stays],
  );
  assert.ok(first.failures[0]!.queuedAt instanceof Date);
  await assert.rejects(storage.read(goes), { code: 'FILE_NOT_FOUND' });
  assert.deepEqual(await x.queued(), [stays]);

  assert.equal((await sweepFileDeletions(x.db, storage)).removed, 1);
  assert.deepEqual(await x.queued(), []);
});

test('a storage that is down is asked a few times, not once for every file', async () => {
  const x = await setup();
  await queueFileDeletion(
    x.db,
    Array.from({ length: 30 }, () => key('kyc')),
  );
  let asked = 0;
  const down = {
    removeNow: async () => {
      asked += 1;
      throw new Error('R2 is not answering');
    },
  };

  const { removed, failures } = await sweepFileDeletions(x.db, down);

  assert.equal(asked, FAILURES_BEFORE_STOP);
  assert.equal(removed, 0);
  assert.equal(failures.length, FAILURES_BEFORE_STOP);
  assert.equal((await x.queued()).length, 30, 'all of it waits for the next hour');
});

test('files that will not go do not stop the rest: only failures in a row do', async () => {
  const x = await setup();
  const keys = Array.from({ length: 20 }, () => key('kyc'));
  await queueFileDeletion(x.db, keys);
  let asked = 0;
  const flaky = {
    removeNow: async () => {
      asked += 1;
      if (asked % 2 === 0) throw new Error('one bad file');
    },
  };

  const { removed, failures } = await sweepFileDeletions(x.db, flaky);

  assert.deepEqual([removed, failures.length], [10, 10]);
});

test('a second sweep is not started while one is running', async () => {
  let running = 0;
  let most = 0;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let runs = 0;
  const sweep = oneAtATime(async () => {
    runs += 1;
    running += 1;
    most = Math.max(most, running);
    await held;
    running -= 1;
  });

  const [first, second] = [sweep(), sweep()];
  release();
  await Promise.all([first, second]);
  await sweep();

  assert.deepEqual([runs, most], [2, 1]);
});
