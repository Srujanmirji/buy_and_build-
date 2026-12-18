import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { AgentApplicationsRepository } from '../../referral/agent-applications.repository.js';
import { ListingDocumentsRepository } from '../documents/listing-documents.repository.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService, OWNER_LISTING_CAP } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Who may post what, and what an edit, a document or a take-down does to a
 * listing already live (security audit 2026-12-17: M1, M2, M3, M8).
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const FLAT = {
  title: 'Three bedroom flat',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  relationship: 'owner',
  salePricePaise: 60_00_000_00,
} as const;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  let phone = 9800000900;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [`+91${(phone += 1)}`]))
      .rows[0]!.id;
  const applied = async (status: string) => {
    const id = await user();
    await pg.query(
      `insert into identity.agent_applications (user_id, reference_number, agent_type, status)
       values ($1, $2, 'independent_agent', $3)`,
      [id, `AG-${id.slice(0, 8)}`, status],
    );
    return id;
  };
  const admin = await user();
  const repository = new EstateRepository(db as never);
  const estate = new EstateService(
    repository,
    undefined,
    new NotificationsService(new NotificationsRepository()),
    {
      async awardForApprovedListing() {
        return { paid: false as const, reason: 'no_referral_code' as const };
      },
    },
    { remove: async () => undefined },
    undefined,
    undefined,
    new AgentApplicationsRepository(db as never),
  );
  const status = async (id: string) =>
    (await pg.query<{ status: string; is_verified: boolean }>(`select status, is_verified from estate.listings where id = $1`, [id]))
      .rows[0]!;
  return { pg, db, user, applied, admin, repository, estate, status };
}

test('M1: an agent or builder, applied, approved or rejected, cannot post or publish as the owner', async () => {
  const { pg, user, applied, estate } = await setup();
  const refused = { statusCode: 403, code: 'PROFESSIONAL_CANNOT_POST_AS_OWNER' };
  const byRole = await user();
  await pg.query(`update identity.users set role = 'agent' where id = $1`, [byRole]);

  for (const poster of [await applied('submitted'), await applied('approved'), await applied('rejected'), byRole]) {
    await assert.rejects(estate.submit(FLAT as never, poster), refused);
    await assert.rejects(estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, poster), refused);
    // As what they are, it waits for an admin.
    const listing = await estate.submit({ ...FLAT, relationship: 'authorized_agent' } as never, poster);
    assert.equal(listing.status, 'pending_review');
  }

  // A draft started as the owner before applying cannot be published as the owner after.
  const later = await user();
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, later);
  await estate.update(draft.id, later, { title: 'Flat', localityPublic: 'Vidyanagar', city: 'Hubballi', state: 'Karnataka', salePricePaise: 50_00_000_00 } as never);
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status) values ($1, 'AG-LATER', 'independent_agent', 'draft')`,
    [later],
  );
  await assert.rejects(estate.publish(draft.id, later), refused);
});

test('M1: an ordinary owner still posts and publishes live at once', async () => {
  const { user, estate } = await setup();
  const owner = await user();

  assert.equal((await estate.submit(FLAT as never, owner)).status, 'published');
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, { title: 'Flat', localityPublic: 'Vidyanagar', city: 'Hubballi', state: 'Karnataka', salePricePaise: 50_00_000_00 } as never);
  assert.equal((await estate.publish(draft.id, owner)).status, 'published');
});

test('M2: an approved agent listing that changes in substance waits for an admin again', async () => {
  const { applied, admin, repository, estate, status } = await setup();
  const agent = await applied('approved');
  const listing = await estate.submit({ ...FLAT, relationship: 'authorized_agent' } as never, agent);
  await estate.moderate(listing.id, { decision: 'approve' }, admin);
  assert.equal((await status(listing.id)).status, 'published');

  // Sending what is already there, or a detail that is not material, keeps it live.
  await estate.update(listing.id, agent, { title: FLAT.title, facing: 'east' } as never);
  assert.equal((await status(listing.id)).status, 'published');

  await estate.update(listing.id, agent, { title: 'Completely different villa', city: 'Mumbai' } as never);
  assert.equal((await status(listing.id)).status, 'pending_review');
  await assert.rejects(estate.findPublic(listing.listingCode), /No such listing/);

  // Every price a buyer pays, and the free text a buyer reads, counts too.
  for (const change of [
    { annualDuesPaise: 99_00_000_00 },
    { membershipChargePaise: 50_00_000_00 },
    { priceDisplay: 'call_for_price' },
    { directions: 'Totally different text here' },
    { landmark: 'Near the bus stand' },
  ]) {
    await estate.moderate(listing.id, { decision: 'approve' }, admin);
    await estate.update(listing.id, agent, change as never);
    assert.equal((await status(listing.id)).status, 'pending_review', JSON.stringify(change));
  }

  // A PG's name and room prices, and the same rooms sent again keep it live.
  const rooms = [{ sharing: 2, rentPaise: 8_000_00 }];
  const pg = await estate.submit(
    { ...FLAT, purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 8_000_00, propertyType: 'pg', pgFor: 'anyone', pgName: 'Sai', pgRoomOptions: rooms, relationship: 'authorized_agent' } as never,
    agent,
  );
  await estate.moderate(pg.id, { decision: 'approve' }, admin);
  await estate.update(pg.id, agent, { pgRoomOptions: rooms } as never);
  assert.equal((await status(pg.id)).status, 'published');
  for (const change of [{ pgName: 'Other' }, { moveInChargePaise: 1_000_00 }, { electricityChargePaise: 1_000_00 }, { pgRoomOptions: [{ sharing: 1, rentPaise: 1_00_000_00 }] }]) {
    await estate.moderate(pg.id, { decision: 'approve' }, admin);
    await estate.update(pg.id, agent, change as never);
    assert.equal((await status(pg.id)).status, 'pending_review', JSON.stringify(change));
  }

  // Approved again, then new media does the same: a photo, removing one, and removing the video.
  const media = async (change: () => Promise<unknown>) => {
    await estate.moderate(listing.id, { decision: 'approve' }, admin);
    assert.equal((await status(listing.id)).status, 'published');
    await change();
    assert.equal((await status(listing.id)).status, 'pending_review');
  };
  const photoId = crypto.randomUUID();
  await media(() =>
    repository.addPhoto(
      { id: photoId, contentType: 'image/jpeg', kind: 'photo', listingId: listing.id, sizeBytes: 10, storageKey: 'listings/p.jpg', tag: null, url: '/p' },
      30,
      agent,
    ),
  );
  await media(() => repository.removePhoto(listing.id, photoId));
  await estate.moderate(listing.id, { decision: 'approve' }, admin);
  const { id: uploadId } = await repository.startVideo(listing.id, { storageKey: 'listings/v.mp4', contentType: 'video/mp4', sizeBytes: 10 }, 'video', agent);
  assert.ok(uploadId);
  await repository.finishVideo(uploadId, listing.id, 'listings/v.mp4', '/v');
  assert.equal((await status(listing.id)).status, 'pending_review');
  await media(() => repository.removeVideos(listing.id));
});

test('M2: a paused, sold or expired agent listing keeps its state when edited, and comes back only through review', async () => {
  const { pg, applied, admin, estate, status } = await setup();
  const agent = await applied('approved');
  const approved = async () => {
    const listing = await estate.submit({ ...FLAT, relationship: 'authorized_agent' } as never, agent);
    await estate.moderate(listing.id, { decision: 'approve' }, admin);
    return listing;
  };

  const paused = await approved();
  await estate.setPaused(paused.id, agent, { isPaused: true });
  await estate.update(paused.id, agent, { title: 'Completely different villa' } as never);
  assert.equal((await status(paused.id)).status, 'paused');
  assert.equal((await estate.setPaused(paused.id, agent, { isPaused: false })).status, 'pending_review');

  // Sold stays sold: an approval must not put it back on sale.
  const sold = await approved();
  await estate.setAvailability(sold.id, agent, { isAvailable: false });
  await estate.update(sold.id, agent, { salePricePaise: 1_00_00_000_00 } as never);
  assert.equal((await status(sold.id)).status, 'unavailable');
  assert.equal((await estate.setAvailability(sold.id, agent, { isAvailable: true })).status, 'pending_review');

  const expired = await approved();
  await pg.query(`update estate.listings set status = 'expired' where id = $1`, [expired.id]);
  await estate.update(expired.id, agent, { city: 'Mumbai' } as never);
  assert.equal((await estate.renew(expired.id, agent)).status, 'pending_review');

  // Untouched since approval, it resumes live.
  const untouched = await approved();
  await estate.setPaused(untouched.id, agent, { isPaused: true });
  assert.equal((await estate.setPaused(untouched.id, agent, { isPaused: false })).status, 'published');
});

test('M2: an owner edits a live listing and it stays live', async () => {
  const { user, estate, status } = await setup();
  const owner = await user();
  const listing = await estate.submit(FLAT as never, owner);

  await estate.update(listing.id, owner, { title: 'Bigger flat', city: 'Dharwad', salePricePaise: 55_00_000_00 } as never);

  assert.equal((await status(listing.id)).status, 'published');
});

test('M2: a listing posted as the owner before applying as an agent is checked again when it changes', async () => {
  const { pg, user, estate, status } = await setup();
  const poster = await user();
  const listing = await estate.submit(FLAT as never, poster);
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status) values ($1, 'AG-AFTER', 'independent_agent', 'rejected')`,
    [poster],
  );

  await estate.update(listing.id, poster, { title: 'Completely different villa', city: 'Mumbai' } as never);

  assert.equal((await status(listing.id)).status, 'pending_review');
});

test('M3: the verified badge goes when where or what the property is changes, or its document does', async () => {
  const { pg, db, user, estate, status } = await setup();
  const owner = await user();
  const listing = await estate.submit(FLAT as never, owner);
  const verify = () => pg.query(`update estate.listings set is_verified = true where id = $1`, [listing.id]);

  await verify();
  await estate.update(listing.id, owner, { title: 'Sunny three bedroom flat', salePricePaise: 58_00_000_00 } as never);
  assert.equal((await status(listing.id)).is_verified, true);

  await estate.update(listing.id, owner, { city: 'Pune', localityPublic: 'Baner' } as never);
  assert.equal((await status(listing.id)).is_verified, false);

  await verify();
  await estate.update(listing.id, owner, { carpetAreaSqft: 1400 } as never);
  assert.equal((await status(listing.id)).is_verified, false);

  const documents = new ListingDocumentsRepository(db as never);
  for (const key of ['listings/deed-1.pdf', 'listings/deed-2.pdf']) {
    await verify();
    await documents.put({ listingId: listing.id, kind: 'ownership_proof', storageKey: key, fileName: 'deed.pdf', postedByUserId: owner, sizeBytes: 10 });
    assert.equal((await status(listing.id)).is_verified, false);
  }
});

test('M8: a listing taken down stays as the record, and its poster posts through review for 30 days', async () => {
  const { pg, user, admin, estate } = await setup();
  const owner = await user();
  const listing = await estate.submit(FLAT as never, owner);
  await estate.takeDown(listing.id, { reason: 'Fake listing, not the owner' }, admin);

  await assert.rejects(estate.deleteOwned(listing.id, owner), { statusCode: 409, code: 'LISTING_KEPT_AFTER_TAKE_DOWN' });
  assert.equal((await pg.query(`select 1 from estate.listings where id = $1`, [listing.id])).rows.length, 1);

  // "Post again", or the same body sent again.
  assert.equal((await estate.submit(FLAT as never, owner)).status, 'pending_review');
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, { title: 'Flat', localityPublic: 'Vidyanagar', city: 'Hubballi', state: 'Karnataka', salePricePaise: 50_00_000_00 } as never);
  assert.equal((await estate.publish(draft.id, owner)).status, 'pending_review');

  // Past the 30 days, owners go live at once again.
  await pg.query(`update estate.listings set reviewed_at = now() - interval '31 days' where id = $1`, [listing.id]);
  assert.equal((await estate.submit(FLAT as never, owner)).status, 'published');
});

test('M8: deleting a listing hidden by reports sends the next one to review', async () => {
  const { pg, user, estate } = await setup();
  const owner = await user();
  const listing = await estate.submit(FLAT as never, owner);
  await pg.query(`update estate.listings set status = 'under_review' where id = $1`, [listing.id]);

  await estate.deleteOwned(listing.id, owner);

  assert.equal((await estate.submit(FLAT as never, owner)).status, 'pending_review');
  // Someone else is not affected.
  assert.equal((await estate.submit(FLAT as never, await user())).status, 'published');
});

test('M8: an owner holds at most a capped number of listings and drafts', async () => {
  const { pg, user, estate } = await setup();
  const owner = await user();
  const live = await estate.submit(FLAT as never, owner);
  for (let index = 1; index < OWNER_LISTING_CAP; index += 1) {
    await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  }

  const full = { statusCode: 409, code: 'LISTING_LIMIT_REACHED' };
  await assert.rejects(estate.submit(FLAT as never, owner), full);
  await assert.rejects(estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner), full);

  // One that expired no longer counts.
  await pg.query(`update estate.listings set status = 'expired' where id = $1`, [live.id]);
  assert.equal((await estate.submit(FLAT as never, owner)).status, 'published');
});
