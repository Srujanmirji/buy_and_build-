import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { zSubmitListingRequest, zUpdateListingRequest } from '@buybuild/contracts/schemas';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Property onboarding PR 6a: the review step's fields (V2, V4–V8, V14). Who
 * may give each, on which kind of listing, and which ones stay private.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const SECOND = '98450 12345';
const SECOND_E164 = '+919845012345';
const PRIVATE_KEYS = ['isExclusive', 'shownBy', 'secondaryPhone', 'unitNumber', 'exactAddress'];

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000560'), ('+919800000561') returning id`,
  );
  const owner = rows[0]!.id;
  const agent = rows[1]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (details: Record<string, unknown>, userId = owner) =>
    estate.submit(
      {
        title: 'A home',
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        salePricePaise: 60_00_000_00,
        ...details,
      } as never,
      userId,
    );
  const sale = (details: Record<string, unknown> = {}) => post(details);
  const rental = (details: Record<string, unknown> = {}) =>
    post({ purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 18_000_00, ...details });
  const byAgent = (details: Record<string, unknown> = {}, relationship = 'authorized_agent') =>
    post({ relationship, ...details }, agent);
  const column = async (id: string) =>
    (
      await pg.query<Record<string, unknown>>(
        `select is_exclusive, share_with_agents, visit_availability, shown_by, secondary_phone, legal_docs, rera_approved
           from estate.listings where id = $1`,
        [id],
      )
    ).rows[0]!;
  return { owner, agent, estate, sale, rental, byAgent, column };
}

const PG = { propertyType: 'pg', pgFor: 'anyone', pgRoomOptions: [{ sharing: 2, rentPaise: 8_000_00 }] };

function assertNoPrivate(value: unknown): void {
  const json = JSON.stringify(value);
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node && typeof node === 'object') {
      for (const key of PRIVATE_KEYS) assert.ok(!(key in node), `public JSON carries ${key}`);
      Object.values(node).forEach(walk);
    }
  };
  walk(JSON.parse(json));
  assert.ok(!json.includes('9845012345'), 'public JSON carries the second number');
}

test('an owner gives every review field; the private ones reach only the owner', async () => {
  const { owner, estate, sale } = await setup();
  const listing = await sale({
    isExclusive: true,
    shareWithAgents: false,
    visitAvailability: { days: 'weekends', allDay: false, from: '10:00', to: '18:00' },
    shownBy: 'neighbour',
    secondaryPhone: SECOND,
    legalDocs: { khata: 'a_khata', saleDeed: true, propertyTaxPaid: false },
  });
  await sale({ title: 'Another home' });

  const own = await estate.findOwn(listing.id, owner);
  assert.equal(own.isExclusive, true);
  assert.equal(own.shownBy, 'neighbour');
  assert.equal(own.secondaryPhone, SECOND_E164);

  const shown = await estate.findPublic(listing.listingCode);
  assert.equal(shown.shareWithAgents, false);
  assert.deepEqual(shown.visitAvailability, { days: 'weekends', allDay: false, from: '10:00', to: '18:00' });
  assert.deepEqual(shown.legalDocs, { khata: 'a_khata', saleDeed: true, propertyTaxPaid: false });

  assertNoPrivate(shown);
  const { items } = await estate.search({ city: 'Hubballi' } as never);
  assert.ok(items.some((item) => item.listingCode === listing.listingCode));
  assertNoPrivate(items);
  assertNoPrivate(await estate.similar(listing.listingCode));
});

test('a listing that never said keeps sharing with agents', async () => {
  const { estate, sale, column } = await setup();
  const listing = await sale();

  assert.equal((await estate.findPublic(listing.listingCode)).shareWithAgents, true);
  assert.equal((await column(listing.id)).share_with_agents, true);
});

test('a plot says it is RERA approved and which papers it holds', async () => {
  const { estate, sale, column } = await setup();
  const listing = await sale({
    propertyType: 'plot',
    plotAreaSqft: 2_400,
    reraApproved: true,
    legalDocs: { encumbranceCertificate: true, conversionCertificate: true },
  });

  const shown = await estate.findPublic(listing.listingCode);
  assert.equal(shown.reraApproved, true);
  assert.deepEqual(shown.legalDocs, { encumbranceCertificate: true, conversionCertificate: true });
  assert.equal((await column(listing.id)).rera_approved, true);
});

test('only an owner says it is exclusive or turns agents away, on posting and on edits', async () => {
  const { agent, estate, byAgent } = await setup();
  // Every poster who is not the owner: agents and the builder's (developer's) representative.
  for (const relationship of ['authorized_agent', 'exclusive_agent', 'developer_rep']) {
    for (const isExclusive of [true, false]) {
      await assert.rejects(byAgent({ isExclusive }, relationship), { code: 'EXCLUSIVE_FOR_OWNERS_ONLY' });
    }
    await assert.rejects(byAgent({ shareWithAgents: false }, relationship), { code: 'AGENT_CHOICE_FOR_OWNERS_ONLY' });
    const listing = await byAgent({ shareWithAgents: true }, relationship);

    await assert.rejects(estate.update(listing.id, agent, { isExclusive: false }), { code: 'EXCLUSIVE_FOR_OWNERS_ONLY' });
    await assert.rejects(estate.update(listing.id, agent, { shareWithAgents: false }), {
      code: 'AGENT_CHOICE_FOR_OWNERS_ONLY',
    });
  }
});

test('each field is refused on the wrong kind of listing, even when false or empty', async () => {
  const { sale, rental } = await setup();
  const noShowing: Array<[string, () => Record<string, unknown>]> = [
    ['pg', () => PG],
    ['flatmates', () => ({ occupancy: 'flatmates' })],
  ];
  for (const [, kind] of noShowing) {
    await assert.rejects(rental({ ...kind(), shownBy: 'owner' }), { code: 'SHOWING_DETAILS_NOT_ASKED' });
    await assert.rejects(rental({ ...kind(), secondaryPhone: SECOND }), { code: 'SHOWING_DETAILS_NOT_ASKED' });
  }
  for (const propertyType of ['plot', 'agricultural']) {
    await assert.rejects(sale({ propertyType, shownBy: 'other' }), { code: 'SHOWING_DETAILS_NOT_ASKED' });
    await assert.rejects(sale({ propertyType, secondaryPhone: SECOND }), { code: 'SHOWING_DETAILS_NOT_ASKED' });
  }
  await rental({ shownBy: 'tenant', secondaryPhone: SECOND });
  await sale({ propertyType: 'commercial_office', shownBy: 'security', secondaryPhone: SECOND });

  for (const legalDocs of [{ saleDeed: false }, {}]) {
    await assert.rejects(rental({ legalDocs }), { code: 'LEGAL_DOCS_FOR_SALE_ONLY' });
  }
  await sale({ propertyType: 'commercial_office', legalDocs: { occupancyCertificate: true } });

  await assert.rejects(sale({ reraApproved: false }), { code: 'PLOT_DETAILS_ONLY' });
});

test('visit times come as a pair, in order, or not at all', async () => {
  const { sale } = await setup();
  for (const visitAvailability of [
    { days: 'everyday', allDay: true, from: '10:00', to: '18:00' },
    { days: 'everyday', allDay: false, from: '10:00' },
    { days: 'weekdays', allDay: false, from: '18:00', to: '10:00' },
    { days: 'weekdays', allDay: false, from: '10:00', to: '10:00' },
  ]) {
    await assert.rejects(sale({ visitAvailability }), { code: 'INVALID_VISIT_TIMES' });
  }
  await sale({ visitAvailability: { days: 'everyday', allDay: true } });
});

test('a second number is an Indian mobile and not the poster\'s own', async () => {
  const { owner, estate, sale } = await setup();
  for (const secondaryPhone of ['+1 415 555 0100', '12345']) {
    await assert.rejects(sale({ secondaryPhone }), { code: 'PHONE_NOT_SUPPORTED' });
  }
  await assert.rejects(sale({ secondaryPhone: '98000 00560' }), { code: 'SECONDARY_PHONE_IS_YOURS' });

  // Edits and server drafts take their own path to the same rule.
  const listing = await sale();
  await assert.rejects(estate.update(listing.id, owner, { secondaryPhone: '98000 00560' }), {
    code: 'SECONDARY_PHONE_IS_YOURS',
  });
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await assert.rejects(estate.update(draft.id, owner, { secondaryPhone: '+91 98000 00560' }), {
    code: 'SECONDARY_PHONE_IS_YOURS',
  });
});

test('an edit sets, keeps and clears the fields; a new type drops what it does not ask', async () => {
  const { owner, estate, sale, rental, column } = await setup();
  const listing = await sale();
  await estate.update(listing.id, owner, {
    isExclusive: true,
    shareWithAgents: false,
    visitAvailability: { days: 'weekdays', allDay: true },
    shownBy: 'owner',
    secondaryPhone: SECOND,
    legalDocs: { allotmentLetter: true },
  });
  let row = await column(listing.id);
  assert.equal(row.is_exclusive, true);
  assert.equal(row.share_with_agents, false);
  assert.deepEqual(row.visit_availability, { days: 'weekdays', allDay: true });
  assert.equal(row.shown_by, 'owner');
  assert.equal(row.secondary_phone, SECOND_E164);
  assert.deepEqual(row.legal_docs, { allotmentLetter: true });

  await estate.update(listing.id, owner, { title: 'Still a home' });
  assert.equal((await column(listing.id)).secondary_phone, SECOND_E164);

  await estate.update(listing.id, owner, { visitAvailability: null, shownBy: null, secondaryPhone: null, legalDocs: null });
  row = await column(listing.id);
  assert.equal(row.visit_availability, null);
  assert.equal(row.shown_by, null);
  assert.equal(row.secondary_phone, null);
  assert.equal(row.legal_docs, null);
  assert.equal(row.is_exclusive, true);

  const flat = await rental({ shownBy: 'friend_relative', secondaryPhone: SECOND });
  await estate.update(flat.id, owner, { propertyType: 'pg', pgFor: 'anyone', pgRoomOptions: [{ sharing: 2, rentPaise: 8_000_00 }] });
  row = await column(flat.id);
  assert.equal(row.shown_by, null);
  assert.equal(row.secondary_phone, null);

  const plot = await sale({ propertyType: 'plot', plotAreaSqft: 2_400, reraApproved: true });
  await estate.update(plot.id, owner, { propertyType: 'apartment' });
  assert.equal((await column(plot.id)).rera_approved, null);

  // Withdrawn: null clears it on a plot, and is taken on any kind; an answer on a flat is still refused.
  const land = await sale({ propertyType: 'plot', plotAreaSqft: 2_400, reraApproved: false });
  await estate.update(land.id, owner, { reraApproved: null });
  assert.equal((await column(land.id)).rera_approved, null);
  await estate.update(listing.id, owner, { reraApproved: null });
  await assert.rejects(estate.update(listing.id, owner, { reraApproved: true }), { code: 'PLOT_DETAILS_ONLY' });
  assert.equal(zUpdateListingRequest.safeParse({ reraApproved: null }).success, true);
});

test('a server draft saves each field step by step and keeps them on publish', async () => {
  const { owner, agent, estate, column } = await setup();
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await estate.update(draft.id, owner, {
    title: 'Two bedroom flat near the park',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    monthlyRentPaise: 18_000_00,
  });
  await estate.update(draft.id, owner, { isExclusive: false, shareWithAgents: false });
  await estate.update(draft.id, owner, { visitAvailability: { days: 'everyday', allDay: true }, shownBy: 'tenant' });
  await estate.update(draft.id, owner, { secondaryPhone: SECOND });

  const own = await estate.findOwn(draft.id, owner);
  assert.equal(own.isExclusive, false);
  assert.equal(own.shownBy, 'tenant');
  assert.equal(own.secondaryPhone, SECOND_E164);
  assert.equal(own.listing.shareWithAgents, false);

  await estate.publish(draft.id, owner);
  const row = await column(draft.id);
  assert.equal(row.secondary_phone, SECOND_E164);
  assert.equal(row.share_with_agents, false);
  assert.equal(row.shown_by, 'tenant');

  const agentDraft = await estate.startDraft(
    { purpose: 'rent', propertyType: 'apartment', relationship: 'authorized_agent' } as never,
    agent,
  );
  await assert.rejects(estate.update(agentDraft.id, agent, { isExclusive: true }), { code: 'EXCLUSIVE_FOR_OWNERS_ONLY' });

  const pgDraft = await estate.startDraft({ purpose: 'rent', propertyType: 'pg', relationship: 'owner' } as never, owner);
  await assert.rejects(estate.update(pgDraft.id, owner, { shownBy: 'owner' }), { code: 'SHOWING_DETAILS_NOT_ASKED' });
});

test('the contract refuses unknown values and drops unknown keys', () => {
  assert.equal(zUpdateListingRequest.safeParse({ shownBy: 'need_help' }).success, false);
  assert.equal(
    zUpdateListingRequest.safeParse({ visitAvailability: { days: 'everyday', allDay: false, from: '25:00', to: '26:00' } })
      .success,
    false,
  );
  assert.equal(zUpdateListingRequest.safeParse({ legalDocs: { khata: 'yes' } }).success, false);
  assert.equal(zUpdateListingRequest.safeParse({ shownBy: null, secondaryPhone: null }).success, true);

  // The routes pass on the parsed body, so a stray key never reaches storage.
  const parsed = zUpdateListingRequest.parse({ visitAvailability: { days: 'everyday', allDay: true, note: 'x' } });
  assert.deepEqual(parsed.visitAvailability, { days: 'everyday', allDay: true });

  // The routes hand the parsed body to the service: every review field must survive both parsers.
  const fields = {
    isExclusive: true,
    shareWithAgents: false,
    visitAvailability: { days: 'weekends', allDay: false, from: '10:00', to: '18:00' },
    shownBy: 'neighbour',
    secondaryPhone: SECOND,
    legalDocs: { khata: 'e_khata', saleDeed: true },
    reraApproved: false,
  };
  const updated = zUpdateListingRequest.parse(fields);
  assert.deepEqual(Object.fromEntries(Object.keys(fields).map((key) => [key, (updated as Record<string, unknown>)[key]])), fields);
  const submitted = zSubmitListingRequest.safeParse({
    title: 'A home',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    relationship: 'owner',
    salePricePaise: 60_00_000_00,
    ...fields,
  });
  assert.ok(submitted.success);
  assert.deepEqual(
    Object.fromEntries(Object.keys(fields).map((key) => [key, (submitted.data as Record<string, unknown>)[key]])),
    fields,
  );
});
