import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { StorageService } from '../../../platform/storage/storage.service.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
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

async function setup() {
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
  const documents = new ListingDocumentsService(
    new ListingDocumentsRepository(db as never),
    estateRepository,
    storage,
    { record: async (entry) => void audit.push({ action: entry.action, subjectId: entry.subjectId }) },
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

  return { pg, user, poster, admin, estate, documents, listing, audit, badge, root };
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
    () => documents.file(document!.id, { id: stranger, role: 'buyer' }),
    /No such document/,
    'a deed carries a name and an address',
  );

  await rm(root, { recursive: true, force: true });
});

test('the poster and an admin can both open the file', async () => {
  const { poster, admin, documents, listing, root } = await setup();

  await documents.save(listing.id, poster, 'ownership_proof', PNG, 'image/png', 'deed.png');
  const [document] = await documents.listMine(listing.id, poster);

  const asPoster = await documents.file(document!.id, { id: poster, role: 'buyer' });
  assert.equal(asPoster.contentType, 'image/png');
  asPoster.stream.destroy();

  const asAdmin = await documents.file(document!.id, { id: admin, role: 'admin' });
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
