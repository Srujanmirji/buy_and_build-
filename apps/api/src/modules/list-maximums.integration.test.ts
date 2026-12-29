import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { ProductReportsRepository } from './catalogue/product-reports.repository.js';
import { ListingReportsRepository } from './estate/reports/listing-reports.repository.js';
import { PageReportsRepository } from './estate/reports/page-reports.repository.js';
import {
  RequirementReportsRepository,
  ResponseReportsRepository,
} from './estate/reports/requirement-reports.repository.js';
import { RequirementsRepository } from './estate/requirements/requirements.repository.js';
import { SellerReportsRepository } from './seller/seller-reports.repository.js';
import { ProviderReportsRepository } from './trades/provider-reports.repository.js';

test('a list asked for without a page stops at its maximum', async (t) => {
  const pg = new PGlite({ extensions: { pg_trgm } });
  t.after(() => pg.close());
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../db/migrations', import.meta.url)),
  });

  await pg.exec(`
    insert into identity.users (phone, full_name)
      select '+9170' || lpad(i::text, 8, '0'), 'Person ' || i from generate_series(1, 1001) i;
    insert into estate.buyer_requirements (user_id, intent, property_types, city, contact_preference, created_at)
      select id, 'rent', array['apartment'], 'Hubballi', 'in_app', now() - make_interval(mins => i)
      from identity.users, generate_series(1, 201) i where full_name = 'Person 1';
    insert into estate.requirement_responses (requirement_id, responder_user_id, message)
      select r.id, u.id, 'I have one'
      from (select id from estate.buyer_requirements order by created_at desc limit 1) r,
        identity.users u where u.full_name <> 'Person 1' limit 501;
    insert into estate.requirement_reports (requirement_id, reporter_user_id, reason, content)
      select r.id, u.id, 'abusive', 'text'
      from (select id from estate.buyer_requirements order by created_at desc limit 1) r, identity.users u;
  `);
  const { rows } = await pg.query<{ buyer: string; newest: string; oldest: string }>(
    `select u.id as buyer,
       (select id from estate.buyer_requirements order by created_at desc limit 1) as newest,
       (select id from estate.buyer_requirements order by created_at limit 1) as oldest
     from identity.users u where full_name = 'Person 1'`,
  );
  const { buyer, newest, oldest } = rows[0]!;
  const requirements = new RequirementsRepository(db as never);

  const mine = await requirements.listMine(buyer);
  assert.equal(mine.length, 200);
  assert.equal(mine[0]!.requirement.id, newest);
  assert.equal((await requirements.listMine(buyer, oldest))[0]?.requirement.id, oldest);
  assert.equal((await requirements.listResponses(newest)).length, 500);
  assert.equal(
    (await new RequirementReportsRepository(db as never, {} as never).listOpen()).length,
    1001,
  );

  // A report queue is whole: staff see the most-reported first, which a maximum on its rows would break.
  const statements: string[] = [];
  const logged = drizzle(pg, {
    logger: { logQuery: (query) => void statements.push(query) },
  }) as never;
  for (const queue of [
    new ProviderReportsRepository(logged),
    new SellerReportsRepository(logged),
    new ProductReportsRepository(logged),
    new ResponseReportsRepository(logged),
    new ListingReportsRepository(logged),
    new PageReportsRepository(logged),
  ]) {
    statements.length = 0;
    await queue.listOpen();
    assert.ok(
      statements.every((query) => !/ limit /.test(query)),
      statements.join('\n'),
    );
    assert.ok(statements.length > 0);
  }
});
