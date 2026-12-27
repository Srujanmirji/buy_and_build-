import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import sharp from 'sharp';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { StorageService } from '../../../platform/storage/storage.service.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import { erasedPhone } from '../../identity/erased-phone.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { ListingDocumentsRepository } from './listing-documents.repository.js';
import { ListingDocumentsService } from './listing-documents.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Ownership documents, and the badge they earn.
 *
 * The rule worth testing is the one that gives the badge meaning: it cannot be
 * switched on for a listing with nothing on file.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

/** A one-pixel PNG. Real bytes, so the storage allowlist sees a real type. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const track = closeAfterEach();

async function setup({ auditFails = false } = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const root = await mkdtemp(join(tmpdir(), 'bnb-listing-docs-'));
  const storage = new StorageService(root);

  let phone = 9800000120;
  const user = async (admin = false) =>
    (
      await pg.query<{ id: string }>(
        admin
          ? `insert into identity.users (phone, role) values ($1, 'admin') returning id`
          : `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;

  const poster = await user();
  const admin = await user(true);

  const estateRepository = new EstateRepository(db as never);
  const estate = new EstateService(estateRepository);
  const audit: { action: string; subjectId?: string }[] = [];
  // What happened, in order: a look at a document is logged before it is read.
  const events: string[] = [];
  const logged: Record<string, unknown>[] = [];
  const watchedStorage = {
    save: storage.save.bind(storage),
    remove: storage.remove.bind(storage),
    read: async (key: string) => {
      events.push('read');
      return storage.read(key);
    },
  };
  const repository = new ListingDocumentsRepository(db as never);
  const watchedDocuments = Object.assign(Object.create(Object.getPrototypeOf(repository)), repository, {
    listForListing: async (listingId: string) => {
      events.push('list');
      return repository.listForListing(listingId);
    },
  }) as ListingDocumentsRepository;
  const documents = new ListingDocumentsService(
    watchedDocuments,
    estateRepository,
    watchedStorage,
    {
      record: async (entry) => void audit.push({ action: entry.action, subjectId: entry.subjectId }),
      recordBefore: async (entry) => {
        if (auditFails) throw new Error('audit table unavailable');
        events.push(`log ${entry.action}`);
        logged.push({ ...entry });
      },
    },
  );

  const listing = await estate.submit(
    {
      title: '3 BHK near Gokul Road',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Gokul Road',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 7_500_000_000,
    },
    poster,
  );

  const badge = async () =>
    (await estate.findPublic(listing.listingCode)).isVerified;

  const documentsWithNotices = new ListingDocumentsService(
    repository,
    estateRepository,
    storage,
    undefined,
    new NotificationsService(new NotificationsRepository()),
  );

  return { pg, user, poster, admin, estate, documents, documentsWithNotices, listing, audit, badge, root, events, logged };
}

test('an ownership document is stored against the listing', async () => {
  const { poster, documents, listing, root } = await setup();

  const saved = await documents.save(
    listing.id,
    poster,
    'ownership_proof',
    PNG,
    'image/png',
    'sale-deed.png',
  );

  assert.equal(saved.kind, 'ownership_proof');
  assert.equal(saved.fileName, 'sale-deed.png');
  assert.deepEqual(
    (await documents.listMine(listing.id, poster)).map((d) => d.kind),
    ['ownership_proof'],
  );

  await rm(root, { recursive: true, force: true });
});

test('uploading again replaces the first, rather than piling up', async () => {
  const { poster, documents, listing, root } = await setup();

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'first.png');
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'second.png');

  const mine = await documents.listMine(listing.id, poster);
  assert.equal(mine.length, 1, 'a reviewer must not have to guess which copy counts');
  assert.equal(mine[0]!.fileName, 'second.png');

  await rm(root, { recursive: true, force: true });
});

test('a listing with nothing on file cannot be verified', async () => {
  const { admin, documents, listing, badge, audit, root } = await setup();

  await assert.rejects(
    () => documents.verify(listing.id, true, admin),
    /no ownership document/i,
  );

  assert.equal(await badge(), false);
  assert.deepEqual(audit, [], 'nothing happened, so nothing is logged');

  await rm(root, { recursive: true, force: true });
});

test('with a document on file, an admin grants the badge', async () => {
  const { poster, admin, documents, listing, badge, audit, root } = await setup();

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const result = await documents.verify(listing.id, true, admin);

  assert.equal(result.isVerified, true);
  assert.equal(await badge(), true);
  assert.deepEqual(audit, [{ action: 'listing.verified', subjectId: listing.listingCode }]);

  await rm(root, { recursive: true, force: true });
});

test('a badge granted in error can be taken back, document or not', async () => {
  const { poster, admin, documents, listing, badge, root } = await setup();

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  await documents.verify(listing.id, true, admin);
  await documents.verify(listing.id, false, admin);

  assert.equal(await badge(), false);

  await rm(root, { recursive: true, force: true });
});

test('the verified filter now has something true to find', async () => {
  const { poster, admin, documents, estate, listing, root } = await setup();

  assert.equal((await estate.search({ verified: true })).total, 0);

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  await documents.verify(listing.id, true, admin);

  const verified = await estate.search({ verified: true });
  assert.equal(verified.total, 1);
  assert.equal(verified.items[0]!.listingCode, listing.listingCode);

  await rm(root, { recursive: true, force: true });
});

test('somebody else can neither upload to it nor read what is there', async () => {
  const { user, poster, documents, listing, root } = await setup();
  const stranger = await user();

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);

  await assert.rejects(
    () => documents.save(listing.id, stranger, 'ownership_proof', PNG, 'image/png', 'theirs.png'),
    /No such listing/,
  );
  await assert.rejects(() => documents.listMine(listing.id, stranger), /No such listing/);
  await assert.rejects(
    () => documents.file(document!.id, { id: stranger, staffRoles: [] }),
    /No such document/,
    'a deed carries a name and an address',
  );

  await rm(root, { recursive: true, force: true });
});

test('the poster and an admin can both open the file', async () => {
  const { poster, admin, documents, listing, root } = await setup();

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);

  const asPoster = await documents.file(document!.id, { id: poster, staffRoles: [] });
  assert.equal(asPoster.contentType, 'image/png');
  asPoster.stream.destroy();

  const asAdmin = await documents.file(document!.id, { id: admin, staffRoles: ['head_admin'] });
  assert.equal(asAdmin.fileName, 'deed.png');
  asAdmin.stream.destroy();

  await rm(root, { recursive: true, force: true });
});

test('a kind nobody asked for is refused', async () => {
  const { poster, documents, listing, root } = await setup();

  await assert.rejects(
    () => documents.save(listing.id, poster, 'passport', PNG, 'image/png', 'passport.png'),
    /ownership proof or an agent authorisation/i,
  );

  await rm(root, { recursive: true, force: true });
});

test('an admin opening a document is logged, before the file is read', async () => {
  const { poster, admin, documents, listing, root, events, logged } = await setup();
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);

  events.length = 0;
  const file = await documents.file(document!.id, { id: admin, staffRoles: ['head_admin'] });
  file.stream.destroy();

  assert.deepEqual(events, ['log listing.document_viewed', 'read']);
  assert.deepEqual(logged, [
    {
      action: 'listing.document_viewed',
      actorUserId: admin,
      subjectType: 'listing_document',
      subjectId: document!.id,
      detail: { listingCode: listing.listingCode, kind: 'ownership_proof' },
    },
  ]);

  await rm(root, { recursive: true, force: true });
});

test('the poster opening their own document is not logged', async () => {
  const { poster, documents, listing, root, events } = await setup();
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);

  events.length = 0;
  (await documents.file(document!.id, { id: poster, staffRoles: [] })).stream.destroy();

  assert.deepEqual(events, ['read']);
  await rm(root, { recursive: true, force: true });
});

test('a stranger gets the same 404 and nothing is logged', async () => {
  const { user, poster, documents, listing, root, events } = await setup();
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);

  const stranger = await user();
  events.length = 0;
  await assert.rejects(
    () => documents.file(document!.id, { id: stranger, staffRoles: [] }),
    /No such document/,
  );
  assert.deepEqual(events, []);
  await rm(root, { recursive: true, force: true });
});

test('with no log there is no look: neither the file nor the list is shown', async () => {
  const { poster, admin, documents, listing, root, events } = await setup({ auditFails: true });
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);
  events.length = 0;

  await assert.rejects(() => documents.file(document!.id, { id: admin, staffRoles: ['head_admin'] }), {
    code: 'AUDIT_UNAVAILABLE',
  });
  await assert.rejects(() => documents.listForReview(listing.id, admin), {
    code: 'AUDIT_UNAVAILABLE',
  });
  assert.deepEqual(events, [], 'neither the file nor the list is read');
  await rm(root, { recursive: true, force: true });
});

test('an admin listing a listing’s documents is logged first, under its listing code', async () => {
  const { poster, admin, documents, listing, root, logged, events } = await setup();
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  events.length = 0;

  const listed = await documents.listForReview(listing.id, admin);

  assert.deepEqual(events, ['log listing.documents_listed', 'list']);
  assert.deepEqual(
    listed.map((d) => d.kind),
    ['ownership_proof'],
  );
  assert.deepEqual(logged, [
    {
      action: 'listing.documents_listed',
      actorUserId: admin,
      subjectType: 'listing',
      subjectId: listing.listingCode,
    },
  ]);
  await rm(root, { recursive: true, force: true });
});

test('documents of a listing that does not exist: not found, and nothing logged', async () => {
  const { admin, documents, root, logged } = await setup();

  await assert.rejects(
    () => documents.listForReview('00000000-0000-4000-8000-000000000000', admin),
    { code: 'LISTING_NOT_FOUND' },
  );
  assert.deepEqual(logged, []);
  await rm(root, { recursive: true, force: true });
});

test('reviewing documents tells the poster, but not one who has deleted their account', async () => {
  const { pg, poster, admin, listing, documentsWithNotices } = await setup();
  const notices = async () =>
    (await pg.query('select 1 from notifications.notifications where user_id = $1', [poster])).rows.length;

  // Suspended is not deleted: they can come back, and need to know what to fix.
  await pg.query('update identity.users set disabled_at = now() where id = $1', [poster]);
  await documentsWithNotices.review(listing.id, 'rejected', 'The deed is for another plot.', admin);
  assert.equal(await notices(), 1);

  await pg.query('update identity.users set phone = $2 where id = $1', [poster, erasedPhone(poster)]);
  const result = await documentsWithNotices.review(listing.id, 'more_needed', 'Add the tax receipt.', admin);
  assert.equal(result.outcome, 'more_needed');
  assert.equal(await notices(), 1);
});

test('proof added to a reviewed live listing sends it back to the queue, still live', async () => {
  const { pg, poster, admin, estate, documents, listing, root } = await setup();
  const queued = async () => (await estate.moderationQueue()).map((item) => item.id);
  await pg.query('update estate.listings set reviewed_by = $2, reviewed_at = now() where id = $1', [listing.id, admin]);
  assert.deepEqual(await queued(), []);

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');

  assert.deepEqual(await queued(), [listing.id]);
  const { rows } = await pg.query<{ status: string }>('select status from estate.listings where id = $1', [listing.id]);
  assert.equal(rows[0]!.status, 'published');
  await rm(root, { recursive: true, force: true });
});

test('proof added to a rejected listing keeps its review date, which holds back the next one', async () => {
  const { pg, poster, admin, documents, listing, root } = await setup();
  await pg.query(`update estate.listings set status = 'rejected', reviewed_by = $2, reviewed_at = now() where id = $1`, [
    listing.id,
    admin,
  ]);
  const review = async () =>
    (
      await pg.query<{ status: string; reviewed_at: Date | null }>(
        'select status, reviewed_at from estate.listings where id = $1',
        [listing.id],
      )
    ).rows[0]!;
  const before = await review();
  assert.ok(before.reviewed_at);

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');

  assert.deepEqual(await review(), before);
  await rm(root, { recursive: true, force: true });
});

test('a document refused for lack of space changes nothing on the listing', async () => {
  const { pg, poster, admin, documents, listing, badge, root } = await setup();
  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  await documents.verify(listing.id, true, admin);
  await pg.query('update estate.listings set reviewed_by = $2, reviewed_at = now() where id = $1', [listing.id, admin]);
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, sort_order, size_bytes)
     select $1, 'photo', '/filler-' || n, n, 2000000000 from generate_series(1, 2) n`,
    [listing.id],
  );
  const row = async () => (await pg.query('select * from estate.listings where id = $1', [listing.id])).rows[0];
  const before = await row();

  await assert.rejects(
    () => documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'newer.png'),
    { code: 'STORAGE_QUOTA_EXCEEDED' },
  );

  assert.equal(await badge(), true);
  assert.deepEqual(await row(), before);
  assert.equal((await documents.listMine(listing.id, poster))[0]!.fileName, 'deed.png');
  await rm(root, { recursive: true, force: true });
});

test('a photographed document is stored without its hidden data, with the stored size', async () => {
  const { pg, poster, documents, listing, root } = await setup();
  const MARK = 'GPS 15.3647N 75.1240E';
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#a83' } })
    .withMetadata({ exif: { IFD0: { ImageDescription: MARK } } })
    .jpeg()
    .toBuffer();
  assert.equal(photo.includes(MARK), true);

  await documents.save(listing.id, poster, 'ownership_proof', photo, 'image/jpeg', 'deed.jpg');

  const { rows } = await pg.query<{ storage_key: string; size_bytes: number }>(
    `select storage_key, size_bytes from estate.listing_documents`,
  );
  const stored = await readFile(join(root, rows[0]!.storage_key));
  assert.equal(stored.includes(MARK), false);
  assert.equal(Number(rows[0]!.size_bytes), stored.length);

  await rm(root, { recursive: true, force: true });
});
