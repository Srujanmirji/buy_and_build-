import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { TradesRepository } from './trades.repository.js';
import { TradesService } from './trades.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/** "I'm interested", against real migrations: the counts are SQL. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  await migrate(drizzle(pg), { migrationsFolder });

  const user = async (phone: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [phone],
      )
    ).rows[0]!.id;

  const owner = await user('+919800000100');
  const customers = [
    await user('+919800000101'),
    await user('+919800000102'),
    await user('+919800000103'),
  ];
  await pg.query(
    `insert into trades.providers
       (listing_code, posted_by_user_id, status, business_name, category, locality, city, published_at)
     values ('SRV-2026-000001', $1, 'published', 'Hubli Plumbing Works', 'plumbers',
             'Deshpande Nagar', 'Dharwad', now())`,
    [owner],
  );

  return {
    pg,
    owner,
    customers,
    trades: new TradesService(
      new TradesRepository(drizzle(pg) as never),
      new NotificationsService(new NotificationsRepository()),
    ),
  };
}

test('interest counts people, not taps, and the owner sees no one by name', async () => {
  const { owner, customers, trades } = await setup();
  const [ravi, sneha, deepak] = customers as [string, string, string];

  await trades.showInterest('SRV-2026-000001', { service: 'Drainage', area: 'Saptapur' }, ravi);
  // Tapping again updates the same person's interest.
  await trades.showInterest('SRV-2026-000001', { service: 'Leak repair', area: 'Vidyagiri' }, ravi);
  await trades.showInterest(
    'SRV-2026-000001',
    { service: 'Leak repair', area: 'Vidyagiri' },
    sneha,
  );
  const last = await trades.showInterest('SRV-2026-000001', { service: 'Water tank' }, deepak);

  assert.equal(last.interestCount, 3, 'three people, though four taps');

  const summary = await trades.interestSummary(owner, 'SRV-2026-000001');
  assert.equal(summary.thisMonth, 3);
  assert.equal(summary.thisWeek, 3);
  assert.equal(summary.today, 3);
  assert.deepEqual(summary.topService, { name: 'Leak repair', count: 2 });
  assert.deepEqual(summary.topArea, { name: 'Vidyagiri', count: 2 });
  assert.equal(summary.recent.length, 3);
  assert.equal(summary.recent.find((item) => item.service === 'Water tank')?.area, null);

  const serialised = JSON.stringify(summary);
  for (const id of customers) {
    assert.equal(serialised.includes(id), false, 'no customer id reaches the owner');
  }
  assert.equal(serialised.includes('+91'), false, 'no phone number reaches the owner');
});

test('a number a customer types into the service or area does not reach the owner', async () => {
  const { owner, customers, trades } = await setup();
  await trades.showInterest(
    'SRV-2026-000001',
    { service: 'Leak, call 98450 12345', area: 'Vidyagiri 9845012345' },
    customers[0]!,
  );
  assert.doesNotMatch(JSON.stringify(await trades.interestSummary(owner, 'SRV-2026-000001')), /12345/);
});

test('a number split between the service and the area does not reach the owner', async () => {
  const { owner, customers, trades } = await setup();
  await trades.showInterest('SRV-2026-000001', { service: 'Leak, call 98450', area: '12345' }, customers[0]!);
  await trades.showInterest('SRV-2026-000001', { service: 'Tank 1500', area: 'Hubballi 580029' }, customers[1]!);
  const { recent } = await trades.interestSummary(owner, 'SRV-2026-000001');
  assert.deepEqual(
    recent.map(({ service, area }) => [service, area]).sort(),
    [['Leak, call 98450', null], ['Tank 1500', 'Hubballi 580029']],
  );
});

test('the owner is told once per interested person, and never who', async () => {
  const { pg, owner, customers, trades } = await setup();
  const [ravi, sneha] = customers as [string, string];
  await pg.query(`update identity.users set full_name = 'Ravi Customer' where id = $1`, [ravi]);

  // The service is the customer's own words, so it stays off the lock screen too.
  await trades.showInterest(
    'SRV-2026-000001',
    { service: 'Drainage for Ravi', area: 'Saptapur' },
    ravi,
  );
  await trades.showInterest('SRV-2026-000001', { service: 'Leak repair' }, ravi);
  await trades.showInterest('SRV-2026-000001', { service: 'Leak repair' }, sneha);

  const { rows } = await pg.query<{ user_id: string; title: string; body: string; link: string }>(
    `select user_id, kind, title, body, link from notifications.notifications`,
  );
  assert.equal(rows.length, 2, 'two people, though three taps');
  for (const row of rows) {
    assert.equal(row.user_id, owner);
    assert.equal(row.link, '/account/business');
    assert.match(row.body, /Hubli Plumbing Works/);
  }
  const shown = JSON.stringify(rows);
  for (const secret of ['Ravi', 'Saptapur', '98000001', ravi, sneha])
    assert.equal(shown.includes(secret), false, `${secret} must not reach the owner`);
});

test('an owner whose account is closed is told nothing, and a closed account shows no interest', async () => {
  const { pg, owner, customers, trades } = await setup();
  const [ravi, sneha] = customers as [string, string];
  await pg.query(`update identity.users set disabled_at = now() where id = any($1::uuid[])`, [
    [owner, sneha],
  ]);

  await trades.showInterest('SRV-2026-000001', { service: 'Leak repair' }, ravi);
  await assert.rejects(trades.showInterest('SRV-2026-000001', { service: 'Leak repair' }, sneha), {
    code: 'ACCOUNT_DISABLED',
  });

  const count = async (table: string) =>
    (await pg.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0]!.n;
  assert.equal(await count('notifications.notifications'), 0);
  assert.equal(await count('trades.provider_interests'), 1);
});

test('only the owner reads the summary, and nobody shows interest in their own business', async () => {
  const { owner, customers, trades } = await setup();

  await assert.rejects(trades.interestSummary(customers[0]!, 'SRV-2026-000001'), {
    code: 'PROVIDER_NOT_FOUND',
  });
  await assert.rejects(trades.showInterest('SRV-2026-000001', { service: 'Leak repair' }, owner), {
    code: 'OWN_LISTING',
  });
  await assert.rejects(
    trades.showInterest('SRV-2026-999999', { service: 'Leak repair' }, customers[0]!),
    { code: 'PROVIDER_NOT_FOUND' },
  );
});

test('search results carry the 30-day interest count, and customers see their own list', async () => {
  const { pg, customers, trades } = await setup();
  const [ravi, sneha] = customers as [string, string, string];

  await trades.showInterest('SRV-2026-000001', { service: 'Leak repair' }, ravi);
  await trades.showInterest('SRV-2026-000001', { service: 'Drainage' }, sneha);
  // Interest from two months ago no longer counts towards "this month".
  await pg.query(
    `update trades.provider_interests set created_at = now() - interval '45 days' where user_id = $1`,
    [sneha],
  );

  const page = await trades.search({ category: 'plumbers' });
  assert.equal(page.items[0]?.interestCount, 1);

  const mine = await trades.listMyInterests(ravi);
  assert.equal(mine.length, 1);
  assert.equal(mine[0]?.businessName, 'Hubli Plumbing Works');
  assert.equal(mine[0]?.service, 'Leak repair');
});

test('category counts are per city, published only, and match how search finds a city', async () => {
  const { pg, trades } = await setup();
  const owner = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000199') returning id`,
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into trades.providers
       (listing_code, posted_by_user_id, status, business_name, category, locality, city, published_at)
     values
       ('SRV-2026-000002', $1, 'published', 'Dharwad Electricals', 'electricians', 'Saptapur', 'Dharwad', now()),
       ('SRV-2026-000003', $1, 'draft', 'Draft Plumbing', 'plumbers', 'Saptapur', 'Dharwad', null),
       ('SRV-2026-000004', $1, 'published', 'Belagavi Painters', 'painting', 'Tilakwadi', 'Belagavi', now())`,
    [owner],
  );

  const counts = await trades.categoryCounts('dharwad');
  const byCategory = Object.fromEntries(counts.map((row) => [row.category, row.total]));

  assert.equal(byCategory.plumbers, 1, 'the published plumber counts, the draft does not');
  assert.equal(byCategory.electricians, 1);
  assert.equal(byCategory.painting, undefined, 'another city is not counted');
});
