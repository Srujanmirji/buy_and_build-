import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import sharp from 'sharp';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { buildApp, seed } from '../test-support/whole-app.js';
import { hashSessionToken } from './identity/identity.service.js';
import { NotificationsRepository } from './notifications/notifications.repository.js';
import { NotificationsService } from './notifications/notifications.service.js';

/**
 * IDOR sweep (TASKS-backend 10.2): every route that takes an id in its path, every
 * method, called by somebody with the same role as the resource's owner and no claim
 * on the resource. It must be refused and nothing in the database may move.
 *
 * All refusals run first, on the untouched seed. Then the owner makes the same call
 * with the same body, so a 404 above is the ownership check and not a missing record
 * or a bad body. Staff routes are called by the non-staff owner of the record instead,
 * and prove the record exists.
 *
 * A new route with a `:param` fails this test until a row below calls it, or it is
 * listed as public with the reason.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
/** JSON by default; a Buffer is sent with `type`. */
type Body = object | Buffer;
type Call = {
  method: Method;
  path: string;
  body?: Body;
  type?: string;
  headers?: Record<string, string>;
};
type Guarded = Call & {
  /** Same role as the owner, or for a staff route the person the record is about. */
  as: string;
  /** Who must be able to make this very call, or the SQL that finds the record (staff routes). */
  proof: { as: string; status?: number; why?: string } | { exists: string };
  /** Changes what other owner proofs need, so its own proof waits for them: 1, then 2. */
  proveLate?: 1 | 2;
  /** Only where the refusal is not 403 or 404. */
  refusal?: { status: number; why: string };
};
type Public = Call & { as: string | null; why: string; status: number };

const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');
/** A real picture: the photo routes decode what they are sent. */
const png = {
  body: await sharp({ create: { width: 800, height: 800, channels: 3, background: '#888' } }).png().toBuffer(),
  type: 'image/png',
};
const pdf = { body: PDF, type: 'application/pdf' };

const L = 'PROP-2026-000901';
const SRV = 'SRV-2026-000901';
const ORD = 'ORD-2026-000901';

async function seedRivals(pg: PGlite, ids: Awaited<ReturnType<typeof seed>>) {
  const one = async (sql: string, params: unknown[] = []) =>
    Object.values((await pg.query<Record<string, string>>(sql, params)).rows[0]!)[0]!;
  const person = async (who: string, digits: string) => {
    const id = await one(
      `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
      [`+91${digits}`, `Person ${who}`],
    );
    await pg.query(
      `insert into identity.sessions (user_id, token_hash, expires_at) values ($1, $2, '2099-01-01')`,
      [id, hashSessionToken(`token-${who}`)],
    );
    return id;
  };
  const owner2 = await person('owner2', '9346542018');
  const agent2 = await person('agent2', '9346542019');
  const buyer2 = await person('buyer2', '9346542020');
  await pg.query(
    `insert into identity.seller_applications (user_id, reference_number, status) values ($1, 'SELB2-7Q', 'draft')`,
    [buyer2],
  );

  const listing2 = await one(
    `insert into estate.listings (listing_code, posted_by_user_id, purpose, status, title, locality_public,
       city, state, pincode, property_type, bedrooms, relationship, monthly_rent_paise, published_at, reviewed_at)
     values ('PROP-2026-000905', $1, 'rent', 'published', 'Rival flat', 'Vidyanagar', 'Hubballi', 'Karnataka',
       '580021', 'apartment', 2, 'owner', 1500000, now(), now()) returning id`,
    [owner2],
  );
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status)
     values ($1, 'AGT2-7Q', 'independent_agent', 'draft')`,
    [agent2],
  );
  const builder2 = await one(`select id from identity.users where full_name = 'Person builder2'`);
  const rivalBuilder = await one(
    `insert into estate.builders (slug, name, managed_by_user_id, is_verified)
     values ('rival-builders', 'Rival Builders', $1, true) returning id`,
    [builder2],
  );
  const project2 = await one(
    `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
       name, locality_public, city, state)
     values ('PRJ-2026-000903', $1, $2, 'draft', 'under_construction', 'Rival Towers', 'Vidyanagar', 'Hubballi', 'Karnataka')
     returning id`,
    [rivalBuilder, builder2],
  );

  const draftProjectId = await one(
    `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
       name, locality_public, city, state)
     select 'PRJ-2026-000904', builder_id, posted_by_user_id, 'draft', 'under_construction', 'Draft Towers',
       'Vidyanagar', 'Hubballi', 'Karnataka' from estate.projects where id = $1 returning id`,
    [ids.projectId],
  );

  const code = (suffix: string) =>
    one(`select id from estate.listings where listing_code = 'PROP-2026-000${suffix}'`);
  const pendingListingId = await code('903');
  const media = (kind: string, contentType: string) =>
    one(
      `insert into estate.listing_media (listing_id, kind, url, storage_key, content_type, size_bytes)
       select $1, $2, '/x', storage_key, $3, size_bytes from estate.listing_media where kind = $2 limit 1 returning id`,
      [pendingListingId, kind, contentType],
    );
  const owner = await one(`select id from identity.users where full_name = 'Person owner'`);
  const requestId = await one(`select id from trades.service_requests`);
  // A request with no job yet, so the customer's proof can accept its quote.
  const quotedRequestId = await one(
    `insert into trades.service_requests (customer_id, service_id, brief, pincode, address)
     select customer_id, service_id, 'Second job', pincode, address from trades.service_requests returning id`,
  );
  await pg.query(`insert into trades.request_recipients (request_id, provider_id) values ($1, $2)`, [
    quotedRequestId,
    ids.providerId,
  ]);
  return {
    ...ids,
    listing2,
    project2,
    draftProjectId,
    pendingListingId,
    pendingPhotoId: await media('photo', 'image/jpeg'),
    pendingVideoId: await media('video', 'video/mp4'),
    pendingVoiceId: await media('voice_over', 'audio/mpeg'),
    uploadListingId: await code('904'),
    draftProjectMediaId: await one(
      `insert into estate.project_media (project_id, kind, url, storage_key, content_type, size_bytes)
       select p.id, m.kind, '/x', m.storage_key, m.content_type, m.size_bytes
       from estate.project_media m, estate.projects p where p.project_code = 'PRJ-2026-000904' limit 1 returning id`,
    ),
    ownerId: owner,
    savedSearchId: await one(`select id from estate.saved_searches`),
    blockId: await one(`select id from blocks.user_blocks`),
    responseId: await one(`select id from estate.requirement_responses where requirement_id = $1`, [ids.requirementId]),
    notificationId: await one(`select id from notifications.notifications where user_id = $1`, [owner]),
    revealId: await one(
      `select r.id from reveals.contact_reveals r join identity.users u on u.id = r.user_id
       where r.subject_type = 'listing' and r.shared_with_owner and u.full_name = 'Person buyer'`,
    ),
    materialEnquiryId: await one(`select id from orders.material_enquiries`),
    requestId,
    enquiryId: await one(`select id from trades.provider_enquiries`),
    rivalProviderId: await one(`select id from trades.providers where listing_code = 'SRV-2026-000902'`),
    pendingProviderId: await one(
      `insert into trades.providers (listing_code, posted_by_user_id, status, business_name, category, locality, city, pincode)
       select 'SRV-2026-000903', posted_by_user_id, 'pending_review', 'Unreviewed Plumbing', category, locality, city, pincode
       from trades.providers where id = $1 returning id`,
      [ids.providerId],
    ),
    ticketId: await one(`select id from support.tickets`),
    // A product-group suggestion waiting for the catalogue team.
    suggestionId: await one(
      `insert into catalogue.product_group_suggestions (name, category, brand, option_names, options, fingerprint)
       select 'Audit TMT', category, brand, '{Size}', '[]'::jsonb, 'audit-suggestion'
       from catalogue.skus limit 1 returning id`,
    ),
    builderId: await one(`select id from estate.builders where slug = 'audit-builders'`),
    quoteId: await one(
      `insert into trades.service_quotes (request_id, provider_id, price_paise, scope, exclusions, materials, expires_at)
       values ($2, $1, 15000, 'Fix the tap', '', 'None', '2099-01-01') returning id`,
      [ids.providerId, quotedRequestId],
    ),
  };
}

type Ids = Awaited<ReturnType<typeof seedRivals>>;

function guarded(ids: Ids, uploads: Record<'video' | 'voice-over', string>): Guarded[] {
  const listing = `/v1/listings/${ids.listingId}`;
  const owner = { as: 'owner' };
  const listingRow = (method: Method, path: string, rest: Partial<Guarded> = {}): Guarded => ({
    method,
    path,
    as: 'owner2',
    proof: owner,
    ...rest,
  });
  const provider = (method: Method, path: string, rest: Partial<Guarded> = {}): Guarded => ({
    method,
    path,
    as: 'provider2',
    proof: { as: 'provider' },
    ...rest,
  });
  /** A staff route, called by the person the record is about. */
  const staff = (as: string, method: Method, path: string, exists: string, body?: Body): Guarded => ({
    method,
    path,
    as,
    body,
    proof: { exists },
  });
  const byId = (table: string, id: string) => `select 1 from ${table} where id = '${id}'`;
  const theListing = byId('estate.listings', ids.listingId);
  const theProject = byId('estate.projects', ids.projectId);
  const theProvider = byId('trades.providers', ids.providerId);
  const theOrder = `select 1 from orders.orders where order_code = '${ORD}'`;
  const theSeller = byId('identity.sellers', ids.sellerId);

  const video = (single: 'video' | 'voice-over', contentType: string): Guarded[] => {
    const own = `/v1/listings/${ids.uploadListingId}/${single}/uploads`;
    const upload = uploads[single];
    const piece = { body: Buffer.from('ID3\x00ftypisom\x00\x00\x00\x00', 'latin1'), type: 'application/octet-stream' };
    return [
      listingRow('GET', `${listing}/${single}`),
      listingRow('POST', own, { body: { contentType, sizeBytes: 16 }, proveLate: 1 }),
      listingRow('PUT', `${own}/${upload}/pieces/0`, piece),
      // Their own listing in the path, somebody else's upload id behind it.
      listingRow('PUT', `/v1/listings/${ids.listing2}/${single}/uploads/${upload}/pieces/0`, {
        ...piece,
        proof: { exists: theListing },
      }),
      listingRow('POST', `/v1/listings/${ids.listing2}/${single}/uploads/${upload}/complete`, {
        proof: { exists: theListing },
      }),
      listingRow('POST', `${own}/${upload}/complete`),
      listingRow('DELETE', `${listing}/${single}`),
    ];
  };

  return [
    // Listings: owner against another owner who has a live listing of their own.
    listingRow('GET', `${listing}/edit`),
    // Already published: its owner gets the same answer again.
    listingRow('POST', `${listing}/publish`),
    listingRow('PATCH', listing, { body: { title: 'Taken over' } }),
    listingRow('PATCH', `${listing}/availability`, { body: { isAvailable: false } }),
    listingRow('PATCH', `${listing}/pause`, {
      body: { isPaused: true },
      proof: { as: 'owner', status: 409, why: 'found; the availability proof before it took the listing off the market' },
    }),
    listingRow('POST', `${listing}/renew`, {
      proof: { as: 'owner', status: 409, why: 'found, and not due for renewal' },
    }),
    listingRow('DELETE', `/v1/listings/${ids.pendingListingId}`),

    listingRow('GET', `${listing}/photos`),
    listingRow('POST', `${listing}/photos`, png),
    listingRow('PATCH', `${listing}/photos/${ids.photoId}`, { body: { isCover: true } }),
    listingRow('PATCH', `/v1/listings/${ids.listing2}/photos/${ids.photoId}`, {
      body: { isCover: true },
      proof: { exists: byId('estate.listing_media', ids.photoId) },
    }),
    listingRow('DELETE', `/v1/listings/${ids.listing2}/photos/${ids.photoId}`, {
      proof: { exists: byId('estate.listing_media', ids.photoId) },
    }),
    listingRow('DELETE', `${listing}/photos/${ids.photoId}`),
    // Public once the listing is live; until then only the owner's.
    listingRow('GET', `/v1/listings/photos/${ids.pendingPhotoId}`),
    listingRow('GET', `/v1/listings/videos/${ids.pendingVideoId}`),
    listingRow('GET', `/v1/listings/voice-overs/${ids.pendingVoiceId}`),

    ...video('video', 'video/mp4'),
    ...video('voice-over', 'audio/mpeg'),

    listingRow('GET', `/v1/listings/documents/${ids.documentId}`),
    listingRow('GET', `${listing}/documents`),
    listingRow('PUT', `${listing}/documents/ownership_proof`, pdf),

    // Projects: builder against another approved builder with a project of their own.
    { method: 'GET', path: `/v1/projects/${ids.projectId}`, as: 'builder2', proof: { as: 'builder' } },
    {
      method: 'PATCH',
      path: `/v1/projects/${ids.draftProjectId}`,
      as: 'builder2',
      body: {
        name: 'Taken Towers',
        constructionStatus: 'under_construction',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
      },
      proof: { as: 'builder' },
    },
    {
      method: 'PUT',
      path: `/v1/projects/${ids.draftProjectId}/configurations`,
      as: 'builder2',
      body: { configurations: [] },
      proof: { as: 'builder' },
    },
    {
      method: 'POST',
      path: `/v1/projects/${ids.projectId}/submit`,
      as: 'builder2',
      proof: { as: 'builder', status: 409, why: 'found, and already published' },
    },
    {
      method: 'POST',
      path: `/v1/projects/${ids.draftProjectId}/media?kind=photo`,
      as: 'builder2',
      ...png,
      proof: { as: 'builder' },
    },
    {
      method: 'DELETE',
      path: `/v1/projects/${ids.project2}/media/${ids.draftProjectMediaId}`,
      as: 'builder2',
      refusal: { status: 204, why: 'their own draft in the path: deletes where project = theirs, matches nothing' },
      proof: { exists: byId('estate.project_media', ids.draftProjectMediaId) },
    },
    {
      method: 'DELETE',
      path: `/v1/projects/${ids.draftProjectId}/media/${ids.draftProjectMediaId}`,
      as: 'builder2',
      proof: { as: 'builder' },
    },
    {
      method: 'GET',
      path: `/v1/projects/media/${ids.draftProjectMediaId}`,
      as: 'builder2',
      proof: { as: 'builder' },
    },

    // Requirements: buyer against buyer. Responding needs a lister, which buyer2 is not.
    {
      method: 'PATCH',
      path: `/v1/listings/requirements/${ids.requirementId}`,
      as: 'buyer2',
      body: { city: 'Dharwad' },
      proof: { as: 'buyer' },
    },
    {
      method: 'GET',
      path: `/v1/listings/requirements/${ids.requirementId}/responses`,
      as: 'buyer2',
      proof: { as: 'buyer' },
    },
    {
      method: 'POST',
      path: `/v1/listings/requirements/${ids.requirementId}/responses`,
      as: 'buyer2',
      body: { message: 'Give me this buyer’s number' },
      proof: { as: 'owner2', status: 201, why: 'the capability: a lister with a live listing' },
    },
    {
      method: 'POST',
      path: `/v1/listings/requirements/${ids.requirementId}/responses/${ids.responseId}/reply`,
      as: 'buyer2',
      body: {},
      proof: { as: 'buyer' },
    },
    {
      method: 'DELETE',
      path: `/v1/listings/requirements/${ids.requirementId}`,
      as: 'buyer2',
      proof: { as: 'buyer' },
    },

    // Reports on what only some people can see. A requirement needs the board,
    // a response its buyer, a lead its owner.
    {
      method: 'POST',
      path: `/v1/listings/requirements/${ids.requirementId}/reports`,
      as: 'buyer2',
      body: { reason: 'abusive' },
      proof: { as: 'owner2', status: 201, why: 'the capability: a lister with a live listing' },
    },
    {
      method: 'POST',
      path: `/v1/listings/requirement-responses/${ids.responseId}/reports`,
      as: 'buyer2',
      body: { reason: 'abusive' },
      proof: { as: 'buyer', status: 201 },
    },
    {
      method: 'POST',
      path: `/v1/contact-reveals/received/${ids.revealId}/reports`,
      as: 'owner2',
      body: { reason: 'abusive' },
      proof: { as: 'owner', status: 201 },
    },

    // Routes scoped by "where owner = caller": somebody else's id is a no-op, answered 204
    // so it says nothing about whether the id exists.
    {
      method: 'DELETE',
      path: `/v1/listings/saved-searches/${ids.savedSearchId}`,
      as: 'owner2',
      refusal: { status: 204, why: 'deletes where owner = caller; matches nothing' },
      proof: { as: 'owner', status: 204 },
    },
    {
      method: 'DELETE',
      path: `/v1/blocks/${ids.blockId}`,
      as: 'owner2',
      refusal: { status: 204, why: 'deletes where blocker = caller; matches nothing' },
      proof: { as: 'owner', status: 204 },
    },
    {
      method: 'POST',
      path: `/v1/notifications/${ids.notificationId}/read`,
      as: 'owner2',
      refusal: { status: 204, why: 'updates where recipient = caller; matches nothing' },
      proof: { as: 'owner', status: 204 },
    },
    {
      method: 'DELETE',
      path: `/v1/listings/shortlist/${L}`,
      as: 'buyer2',
      refusal: { status: 204, why: 'deletes from the caller’s own shortlist; the stranger’s row stays' },
      proof: { as: 'stranger', status: 204 },
    },

    {
      method: 'PATCH',
      path: `/v1/contact-reveals/received/${ids.revealId}`,
      as: 'owner2',
      body: { status: 'called' },
      proof: { as: 'owner', status: 204 },
    },

    // Orders: buyer against buyer, driver against driver.
    { method: 'GET', path: `/v1/orders/${ORD}`, as: 'buyer2', proof: { as: 'buyer' } },
    {
      method: 'POST',
      path: `/v1/orders/${ORD}/payment`,
      as: 'buyer2',
      proof: { as: 'buyer', status: 409, why: 'found, and already paid' },
    },
    {
      method: 'POST',
      path: `/v1/orders/${ORD}/cancel`,
      as: 'buyer2',
      proof: { as: 'buyer', status: 409, why: 'found, and already dispatched' },
    },
    {
      method: 'POST',
      path: `/v1/delivery/orders/${ORD}/dispatch`,
      as: 'driver2',
      refusal: { status: 409, why: 'ALREADY_TAKEN: the open-job pool is shared, so a taken job is a conflict' },
      proof: { as: 'driver', status: 409, why: 'found, and already dispatched by them' },
    },
    {
      method: 'POST',
      path: `/v1/delivery/orders/${ORD}/deliver`,
      as: 'driver2',
      body: { deliveryCode: '1234' },
      refusal: { status: 409, why: 'NOT_YOURS: checked before the code is compared' },
      proof: { as: 'driver' },
    },

    // Sellers and agents.
    {
      method: 'POST',
      path: `/v1/seller/enquiries/${ids.materialEnquiryId}/status`,
      as: 'seller2',
      body: { status: 'called' },
      proof: { as: 'seller' },
    },
    {
      method: 'DELETE',
      path: `/v1/seller/applications/documents/${ids.sellerDocumentId}`,
      as: 'seller2',
      proof: { as: 'seller', status: 409, why: 'found, and locked because the application is approved' },
    },
    {
      method: 'DELETE',
      path: `/v1/agent-applications/documents/${ids.agentDocumentId}`,
      as: 'agent2',
      proof: { as: 'agent', status: 409, why: 'found, and locked while the application is in review' },
    },

    // Providers and service work: provider against another published provider.
    provider('PATCH', `/v1/providers/mine/${SRV}`, { body: { about: 'Taken over' }, proveLate: 2 }),
    provider('GET', `/v1/providers/mine/${SRV}/interests`),
    provider('PATCH', `/v1/providers/mine/${SRV}/status`, { body: { action: 'pause' }, proveLate: 2 }),
    provider('GET', `/v1/services/providers/${ids.providerId}/checks`),
    provider('GET', `/v1/services/providers/${ids.providerId}/checks/${ids.checkKind}/file`),
    provider('PUT', `/v1/services/providers/${ids.providerId}/checks/gstin`, {
      ...pdf,
      headers: { 'x-reference': '29ABCDE1234F1Z5' },
    }),
    provider('GET', `/v1/services/professionals/${ids.providerId}/settings`),
    provider('PUT', `/v1/services/professionals/${ids.providerId}/profile`, {
      body: {
        isExpert: true,
        headline: 'Taken over',
        expertTypes: [],
        specializations: [],
        languages: [],
        consultationModes: [],
        credentials: '',
        isActive: false,
      },
      proof: { as: 'provider', status: 409, why: 'found, and refused because a plumber is not an expert advisory business' },
    }),
    provider('POST', `/v1/services/professionals/${ids.providerId}/portfolio`, {
      body: {
        title: 'Not my work',
        description: 'A job somebody else did',
        imageUrl: '',
        category: 'plumbers',
        year: 2025,
        city: 'Hubballi',
      },
    }),
    provider('PUT', `/v1/services/portfolio/${ids.portfolioId}/image`, png),
    provider('DELETE', `/v1/services/portfolio/${ids.portfolioId}`),
    provider('PUT', `/v1/services/offerings/${ids.offeringId}`, { body: { pricePaise: 1 } }),
    provider('PUT', `/v1/services/offerings/${ids.offeringId}/active`, { body: { isActive: false } }),
    provider('POST', `/v1/services/offerings/${ids.offeringId}/slots`, {
      body: { startsAt: '2098-01-01T10:00:00Z', endsAt: '2098-01-01T11:00:00Z', capacity: 1 },
    }),
    // Quoting is for providers the request was sent to, and only as themselves.
    provider('POST', `/v1/services/requests/${ids.requestId}/quotes`, {
      body: {
        providerId: ids.providerId,
        pricePaise: 100,
        scope: 'Fix the tap',
        exclusions: '',
        materials: 'None',
        expiresAt: '2098-01-01T00:00:00Z',
      },
      // A new quote supersedes the seeded one, which the customer's proof accepts.
      proveLate: 1,
    }),
    provider('POST', `/v1/services/requests/${ids.requestId}/messages`, {
      body: { providerId: ids.providerId, body: 'Speaking as somebody else' },
    }),
    // As themselves this time: what refuses is that the request was never sent to them.
    provider('POST', `/v1/services/requests/${ids.requestId}/quotes`, {
      body: {
        providerId: ids.rivalProviderId,
        pricePaise: 100,
        scope: 'Fix the tap',
        exclusions: '',
        materials: 'None',
        expiresAt: '2098-01-01T00:00:00Z',
      },
      proof: { exists: byId('trades.service_requests', ids.requestId) },
    }),
    provider('POST', `/v1/services/requests/${ids.requestId}/messages`, {
      body: { providerId: ids.rivalProviderId, body: 'Not sent to me' },
      proof: { exists: byId('trades.service_requests', ids.requestId) },
    }),
    provider('GET', `/v1/services/attachments/${ids.attachmentId}`),
    {
      method: 'PUT',
      path: `/v1/services/requests/${ids.requestId}/attachment`,
      as: 'buyer2',
      ...pdf,
      proof: { as: 'buyer' },
    },
    {
      method: 'POST',
      path: `/v1/services/quotes/${ids.quoteId}/accept`,
      as: 'buyer2',
      body: { idempotencyKey: '0b7e0a52-31d4-4c39-9d59-0a4f0c3f7a11' },
      proof: { as: 'buyer' },
    },
    // A job has two parties; neither a rival provider nor another customer is one.
    ...(['provider2', 'buyer2'] as const).flatMap((as): Guarded[] => [
      { method: 'GET', path: `/v1/services/jobs/${ids.jobId}/session`, as, proof: { as: 'buyer' } },
      {
        method: 'POST',
        path: `/v1/services/jobs/${ids.jobId}/messages`,
        as,
        body: { body: 'Let me in' },
        proof: { as: 'buyer' },
      },
      {
        method: 'PUT',
        path: `/v1/services/jobs/${ids.jobId}/meeting`,
        as,
        body: { meetingUrl: 'https://meet.google.com/abc-defg-hij' },
        proof: { as: 'provider', status: 409, why: 'found, and not a video consultation' },
      },
      {
        method: 'POST',
        path: `/v1/services/jobs/${ids.jobId}/review`,
        as,
        body: { rating: 1, body: 'Not my job to review' },
        proof: { as: 'buyer', status: 409, why: 'found, and not finished yet' },
      },
      {
        method: 'POST',
        path: `/v1/services/jobs/${ids.jobId}/actions`,
        as,
        body: { action: 'cancel', reason: 'Not my job' },
        proof: { as: 'buyer' },
      },
    ]),

    // The routes that are open for a published record are closed until it is one.
    ...unpublished(ids),

    // Staff routes: the person the record is about is not staff.
    staff('owner', 'PUT', '/v1/admin/delivery-areas/580021', `select 1 from geo.delivery_rates where pincode = '580021'`, { baseFeePaise: 0 }),
    staff('owner', 'DELETE', '/v1/admin/delivery-areas/580021', `select 1 from geo.delivery_rates where pincode = '580021'`),
    staff('buyer', 'POST', `/v1/admin/support-tickets/${ids.ticketId}/respond`, byId('support.tickets', ids.ticketId), {}),
    staff('seller', 'GET', `/v1/admin/seller-applications/${ids.sellerApplicationId}/documents`, byId('identity.seller_applications', ids.sellerApplicationId)),
    staff('seller', 'GET', `/v1/admin/seller-applications/documents/${ids.sellerDocumentId}/file`, byId('identity.seller_application_documents', ids.sellerDocumentId)),
    staff('seller', 'PATCH', `/v1/admin/sellers/${ids.sellerId}/commission`, theSeller, { commissionBp: 0 }),
    staff('seller', 'POST', `/v1/admin/seller-applications/${ids.sellerApplicationId}/review`, byId('identity.seller_applications', ids.sellerApplicationId), {}),
    staff('owner', 'POST', `/v1/admin/users/${ids.ownerId}/disabled`, byId('identity.users', ids.ownerId), { disabled: true }),
    staff('owner', 'POST', `/v1/admin/users/${ids.ownerId}/role`, byId('identity.users', ids.ownerId), { role: 'admin' }),
    staff('seller', 'PATCH', `/v1/admin/sellers/${ids.sellerId}/status`, theSeller, { status: 'suspended' }),
    staff('owner', 'POST', `/v1/admin/users/${ids.ownerId}/blocked`, byId('identity.users', ids.ownerId), { blocked: true }),
    staff('owner', 'PUT', `/v1/admin/users/${ids.ownerId}/staff-roles`, byId('identity.users', ids.ownerId), { roles: ['head_admin'] }),
    staff('owner', 'POST', `/v1/admin/users/${ids.ownerId}/driver`, byId('identity.users', ids.ownerId), { driver: true }),
    staff('buyer', 'POST', `/v1/admin/orders/${ORD}/refunds`, theOrder, {}),
    // No unapplied payment is seeded: the staff gate answers before the id is read.
    staff('buyer', 'POST', `/v1/admin/unapplied-payments/${ids.orderId}/refund`, theOrder, {}),
    staff('buyer', 'POST', `/v1/admin/unapplied-payments/${ids.orderId}/resolve`, theOrder, {}),
    // Dismissing is the catalogue team's; refused, it is still waiting.
    staff(
      'owner',
      'POST',
      `/v1/admin/product-group-suggestions/${ids.suggestionId}/dismiss`,
      `select 1 from catalogue.product_group_suggestions where id = '${ids.suggestionId}' and status = 'pending'`,
    ),
    staff('owner', 'PATCH', `/v1/ads/admin/${ids.adId}`, byId('ads.ads', ids.adId), {}),
    staff('owner', 'DELETE', `/v1/ads/admin/${ids.adId}`, byId('ads.ads', ids.adId)),
    { ...staff('owner', 'PUT', `/v1/ads/admin/${ids.adId}/image`, byId('ads.ads', ids.adId)), ...png },
    staff('owner', 'GET', `/v1/listings/admin/${ids.listingId}/documents`, theListing),
    staff('owner', 'PATCH', `/v1/listings/admin/${ids.listingId}/verification`, theListing, {}),
    staff('owner', 'POST', `/v1/listings/admin/${ids.listingId}/documents/review`, theListing, {}),
    staff('owner', 'POST', `/v1/listings/admin/${ids.listingId}/take-down`, theListing, { reason: 'Mine to remove?' }),
    staff('owner', 'POST', `/v1/listings/admin/${ids.listingId}/photos/${ids.photoId}/remove`, byId('estate.listing_media', ids.photoId), { reason: 'Not staff' }),
    staff('owner', 'PATCH', `/v1/listings/admin/${ids.pendingListingId}/moderate`, byId('estate.listings', ids.pendingListingId), { decision: 'approve' }),
    staff('owner', 'POST', `/v1/listings/admin/${ids.listingId}/reports/resolve`, theListing, {}),
    staff('buyer', 'POST', `/v1/listings/requirements/${ids.requirementId}/remove`, byId('estate.buyer_requirements', ids.requirementId), { reason: 'Not staff' }),
    staff('builder', 'PATCH', `/v1/projects/admin/${ids.projectId}/moderate`, theProject, { decision: 'approve' }),
    staff('builder', 'POST', `/v1/projects/admin/${ids.projectId}/rera-verified`, theProject, {}),
    staff('builder', 'POST', `/v1/projects/admin/builders/${ids.builderId}/verified`, byId('estate.builders', ids.builderId), {}),
    staff('agent', 'POST', `/v1/agent-applications/admin/${ids.agentApplicationId}/designation`, byId('identity.agent_applications', ids.agentApplicationId), {}),
    staff('agent', 'POST', `/v1/agent-applications/admin/${ids.agentApplicationId}/rera-verified`, byId('identity.agent_applications', ids.agentApplicationId), {}),
    staff('agent', 'GET', `/v1/agent-applications/admin/${ids.agentApplicationId}/documents`, byId('identity.agent_applications', ids.agentApplicationId)),
    staff('agent', 'GET', `/v1/agent-applications/admin/documents/${ids.agentDocumentId}/file`, byId('identity.agent_application_documents', ids.agentDocumentId)),
    staff('agent', 'POST', `/v1/agent-applications/admin/${ids.agentApplicationId}/review`, byId('identity.agent_applications', ids.agentApplicationId), {}),
    staff('agent', 'PATCH', `/v1/referral/admin/agents/BNBAUDIT7`, `select 1 from referral.agents where code = 'BNBAUDIT7'`, {}),
    staff('agent', 'GET', `/v1/referral/admin/withdrawals/${ids.withdrawalId}/payout-account`, byId('referral.withdrawals', ids.withdrawalId)),
    staff('agent', 'PATCH', `/v1/referral/admin/withdrawals/${ids.withdrawalId}`, byId('referral.withdrawals', ids.withdrawalId), {}),
    staff('provider', 'GET', `/v1/services/admin/providers/${ids.providerId}/checks`, theProvider),
    staff('provider', 'PUT', `/v1/services/admin/providers/${ids.providerId}/checks/${ids.checkKind}`, theProvider, { decision: 'approve' }),
    staff('provider', 'GET', `/v1/services/admin/providers/${ids.providerId}/checks/identity/reference`, theProvider),
    staff('provider', 'GET', `/v1/services/admin/providers/${ids.providerId}/checks/${ids.checkKind}/file`, theProvider),
    staff('provider', 'PUT', `/v1/services/admin/providers/${ids.providerId}`, theProvider, {}),
    staff('provider', 'PUT', `/v1/services/admin/catalogue/plumbers`, theProvider, {}),
    staff('provider', 'PUT', `/v1/services/admin/enquiries/${ids.enquiryId}`, byId('trades.provider_enquiries', ids.enquiryId), {}),
  ];
}

function unpublished(ids: Ids): Guarded[] {
  const listing = { exists: `select 1 from estate.listings where id = '${ids.pendingListingId}' and status = 'pending_review'` };
  const project = { exists: `select 1 from estate.projects where project_code = 'PRJ-2026-000902' and status = 'pending_review'` };
  const business = { exists: `select 1 from trades.providers where id = '${ids.pendingProviderId}' and status = 'pending_review'` };
  const as = 'buyer2';
  const body = { reason: 'wrong_info' };
  const code = 'PROP-2026-000903';
  const srv = 'SRV-2026-000903';
  return [
    { method: 'GET', path: `/v1/listings/public/${code}`, as, proof: listing },
    { method: 'GET', path: `/v1/listings/public/${code}/similar`, as, proof: listing },
    { method: 'PUT', path: `/v1/listings/shortlist/${code}`, as, proof: listing },
    { method: 'POST', path: `/v1/listings/${code}/reports`, as, body, proof: listing },
    { method: 'GET', path: '/v1/projects/public/PRJ-2026-000902', as, proof: project },
    { method: 'POST', path: '/v1/projects/public/PRJ-2026-000902/reports', as, body, proof: project },
    { method: 'GET', path: `/v1/providers/${srv}`, as, proof: business },
    { method: 'GET', path: `/v1/services/professionals/${srv}`, as, proof: business },
    { method: 'POST', path: `/v1/providers/${srv}/interest`, as, body: { service: 'Tap repair' }, proof: business },
    { method: 'POST', path: `/v1/providers/${srv}/reports`, as, body, proof: business },
  ];
}

function open(ids: Ids): Public[] {
  const published = 'public by design: a published page or its file';
  const anyone = (path: string, why = published, status = 200): Public => ({
    method: 'GET',
    path,
    as: null,
    why,
    status,
  });
  const report = 'open to any signed-in user by design: reporting what they can see; writes their own report';
  return [
    anyone(`/v1/listings/public/${L}`),
    anyone(`/v1/listings/public/${L}/similar`),
    anyone(`/v1/listings/public/${L}/unavailable`, 'a stub only for a paused or expired listing; a published one is a plain 404', 404),
    {
      method: 'POST',
      path: `/v1/listings/public/${L}/views`,
      as: null,
      why: 'counts one read of a published page for anyone; changes nothing a person owns, and always answers 204',
      status: 204,
    },
    anyone(`/v1/listings/photos/${ids.photoId}`),
    anyone(`/v1/listings/videos/${ids.videoId}`),
    anyone(`/v1/listings/voice-overs/${ids.voiceId}`),
    anyone('/v1/listings/places/hubballi'),
    anyone('/v1/listings/places/hubballi/vidyanagar'),
    anyone(`/v1/projects/media/${ids.projectMediaId}`),
    anyone('/v1/projects/public/PRJ-2026-000901'),
    anyone('/v1/projects/builders/audit-builders'),
    anyone(`/v1/providers/${SRV}`),
    anyone(`/v1/services/professionals/${SRV}`),
    anyone(`/v1/services/portfolio/${ids.portfolioId}/image/${ids.portfolioFile}`),
    anyone(`/v1/catalogue/sellers/${ids.sellerId}?pincode=580021`, 'public shop page'),
    anyone('/v1/catalogue/skus/SKU-7Q/sellers?pincode=580021', 'public product page'),
    anyone('/v1/catalogue/skus/SKU-7Q/options', 'public product page: its sizes or grades'),
    anyone('/v1/geo/pincodes/580021', 'public reference data'),
    anyone(`/v1/ads/${ids.adId}/click`, 'public: a live ad’s link', 302),
    anyone(`/v1/ads/${ids.adId}/image`, 'public: a live ad’s picture'),
    anyone(`/v1/catalogue/photos/${ids.productPhotoId}`, 'public: a product’s picture'),
    { method: 'POST', path: `/v1/ads/${ids.adId}/impressions`, as: null, status: 204, why: 'public counter for a live ad' },
    {
      method: 'GET',
      path: '/v1/referral/codes/BNBAUDIT7',
      as: 'agent2',
      status: 200,
      why: 'any signed-in user checks a code they were given; the code is the capability',
    },
    {
      method: 'PUT',
      path: '/v1/listings/shortlist/PROP-2026-000902',
      as: 'buyer2',
      status: 204,
      why: 'any signed-in user may shortlist a published listing; writes their own row',
    },
    {
      method: 'PUT',
      path: '/v1/agent-applications/documents/pan',
      as: 'agent2',
      ...pdf,
      status: 200,
      why: ':kind is a document type, not an id; the application is looked up from the caller',
    },
    {
      method: 'PUT',
      path: '/v1/seller/applications/documents/pan',
      as: 'buyer2',
      ...pdf,
      status: 200,
      why: ':kind is a document type, not an id; the application is looked up from the caller',
    },
    { method: 'POST', path: `/v1/listings/${L}/reports`, as: 'buyer2', body: { reason: 'wrong_info' }, status: 201, why: report },
    { method: 'POST', path: `/v1/projects/public/PRJ-2026-000901/reports`, as: 'buyer2', body: { reason: 'wrong_info' }, status: 201, why: report },
    { method: 'POST', path: `/v1/projects/builders/audit-builders/reports`, as: 'buyer2', body: { reason: 'wrong_info' }, status: 201, why: report },
    { method: 'POST', path: `/v1/providers/${SRV}/reports`, as: 'buyer2', body: { reason: 'wrong_info' }, status: 201, why: report },
    { method: 'POST', path: `/v1/catalogue/skus/SKU-7Q/reports`, as: 'buyer2', body: { reason: 'wrong_info' }, status: 201, why: report },
    { method: 'POST', path: `/v1/catalogue/sellers/${ids.sellerId}/reports`, as: 'buyer2', body: { reason: 'wrong_info' }, status: 201, why: report },
    {
      method: 'POST',
      path: `/v1/providers/${SRV}/interest`,
      as: 'buyer2',
      body: { service: 'Tap repair' },
      status: 201,
      why: 'any signed-in user may tell a published business they are interested',
    },
  ];
}

interface Layer {
  route?: { path: string; stack: { method?: string; handle: Handler }[] };
  handle: { stack?: Layer[] };
}
type Handler = (request: unknown, response: unknown, next: unknown) => unknown;

/** Every registered method + `:param` path, each wrapped to record that a request reached it. */
function watchParamRoutes(stack: Layer[], reached: Set<string>, found: string[] = []) {
  for (const layer of stack) {
    if (layer.route) {
      if (!String(layer.route.path).includes(':')) continue;
      const seen = new Set<string>();
      for (const step of layer.route.stack) {
        const method = step.method?.toUpperCase();
        if (!method || seen.has(method)) continue;
        seen.add(method);
        // Indexed: many routers reuse a path such as /:id.
        const name = `${found.length}: ${method} ${layer.route.path}`;
        found.push(name);
        const original = step.handle;
        step.handle = (request, response, next) => {
          reached.add(name);
          return original(request, response, next);
        };
      }
    } else if (layer.handle.stack) {
      watchParamRoutes(layer.handle.stack, reached, found);
    }
  }
  return found;
}

/** Everything the app stores, as one value per table. Sessions move on any authenticated call. */
async function fingerprint(pg: PGlite, tables: string[]) {
  const sql = tables
    .map((table) => `select '${table}' as name, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as hash from ${table} t`)
    .join(' union all ');
  const { rows } = await pg.query<{ name: string; hash: string }>(sql);
  return Object.fromEntries(rows.map((row) => [row.name, row.hash]));
}

test('every route with an id in its path refuses somebody who has no claim on the resource', async (t) => {
  // Both switches answer before any order is looked up, which would make the refusals mean nothing.
  const env = { MATERIALS_ORDERING: 'true', CASHFREE_CLIENT_ID: 'test-only', CASHFREE_CLIENT_SECRET: 'test-only' };
  const saved = Object.keys(env).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, env);
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-idor-'));
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return rm(storageDir, { recursive: true, force: true });
  });
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const ids = await seedRivals(pg, await seed(pg, storageDir));

  const app = buildApp(db as never, storageDir, new NotificationsService(new NotificationsRepository()));
  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  let visitor = 0;
  const call = async ({ method, path, body, type, headers }: Call, who: string | null) => {
    const raw = Buffer.isBuffer(body);
    visitor += 1;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        // The per-IP write limit is not what is under test.
        'x-real-ip': `10.9.${visitor >> 8}.${visitor & 255}`,
        ...(who ? { authorization: `Bearer token-${who}` } : {}),
        ...(method === 'GET' ? {} : { 'content-type': type ?? 'application/json' }),
        ...headers,
      },
      body: method === 'GET' ? undefined : raw ? new Uint8Array(body) : JSON.stringify(body ?? {}),
    });
    return { status: response.status, text: await response.text() };
  };

  // Uploads the owner has in flight, for the routes that take an upload id.
  const start = async (single: string, contentType: string) => {
    const path = `/v1/listings/${ids.uploadListingId}/${single}/uploads`;
    const { status, text } = await call({ method: 'POST', path, body: { contentType, sizeBytes: 16 } }, 'owner');
    assert.equal(status, 201, text);
    return (JSON.parse(text) as { uploadId: string }).uploadId;
  };
  const uploads = { video: await start('video', 'video/mp4'), 'voice-over': await start('voice-over', 'audio/mpeg') };

  const { rows } = await pg.query<{ name: string }>(
    `select quote_ident(schemaname) || '.' || quote_ident(tablename) as name from pg_tables
     where schemaname not in ('pg_catalog', 'information_schema', 'drizzle')
       and (schemaname, tablename) <> ('identity', 'sessions')`,
  );
  const tables = rows.map((row) => row.name);

  const reached = new Set<string>();
  const registered = watchParamRoutes((app.router as unknown as { stack: Layer[] }).stack, reached);
  const problems: string[] = [];
  const rowsUnderTest = guarded(ids, uploads);

  let before = await fingerprint(pg, tables);
  for (const row of rowsUnderTest) {
    const { status, text } = await call(row, row.as);
    const label = `${row.as} ${row.method} ${row.path} -> ${status}`;
    const refused = row.refusal ? status === row.refusal.status : status === 403 || status === 404;
    if (!refused) problems.push(`${label}: not refused ${text.slice(0, 250)}`);
    if (text.includes('ROUTE_NOT_FOUND')) problems.push(`${label}: no such route, so nothing was tested`);
    const after = await fingerprint(pg, tables);
    const moved = tables.filter((table) => after[table] !== before[table]);
    if (moved.length > 0) problems.push(`${label}: CHANGED ${moved.join(', ')}`);
    before = after;
  }

  for (const row of rowsUnderTest) {
    if (!('exists' in row.proof)) continue;
    if ((await pg.query(row.proof.exists)).rows.length === 0) problems.push(`${row.path}: the record it protects does not exist`);
  }

  // Only what strangers and rivals reached counts as covered; the owners' calls come after.
  const publicRows = open(ids);
  for (const row of publicRows) {
    const { status, text } = await call(row, row.as);
    if (status !== row.status) problems.push(`public ${row.method} ${row.path} -> ${status}, wanted ${row.status} (${row.why}) ${text.slice(0, 250)}`);
  }
  const covered = new Set(reached);

  // Deletions last, so the other proofs still have their record.
  const rank = (row: Guarded) => (row.method === 'DELETE' ? 3 : (row.proveLate ?? 0));
  const proofs = [...rowsUnderTest].sort((a, b) => rank(a) - rank(b));
  const done = new Set<string>();
  for (const row of proofs) {
    if ('exists' in row.proof) continue;
    const key = `${row.method} ${row.path}`;
    if (done.has(key)) continue;
    done.add(key);
    // A 204 either way says nothing by itself: the owner's call must be seen to do something.
    const noOp = row.refusal?.status === 204;
    const untouched = noOp ? await fingerprint(pg, tables) : null;
    const { status, text } = await call(row, row.proof.as);
    if (untouched) {
      const after = await fingerprint(pg, tables);
      if (tables.every((table) => after[table] === untouched[table])) problems.push(`proof ${row.proof.as} ${key}: changed nothing`);
    }
    const passed = row.proof.status ? status === row.proof.status : status >= 200 && status < 300;
    if (!passed) problems.push(`proof ${row.proof.as} ${key} -> ${status}, wanted ${row.proof.status ?? '2xx'} ${text.slice(0, 250)}`);
  }

  assert.deepEqual(problems, []);
  assert.deepEqual(
    registered.filter((name) => !covered.has(name)),
    [],
    'routes with an id this sweep never calls as a non-owner: add them to guarded(), or to open() with a reason',
  );
  t.diagnostic(`${registered.length} routes with an id; ${rowsUnderTest.length} refused calls; ${publicRows.length} open by design`);
});
