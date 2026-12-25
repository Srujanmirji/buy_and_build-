// @vitest-environment node
// PGlite needs Node's own Blob; jsdom's has no arrayBuffer().
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { EXPERT_ROLE_SPECIALIZATIONS } from '@buybuild/contracts/expert-roles';
import { describe, expect, it } from 'vitest';
import { expertFilters } from '@buybuild/contracts/trade-catalogue';
import { tradeNiches, tradeTerms } from '@buybuild/contracts/trade-labels';
import { expertRoleChoices, expertRoleFields } from '../onboarding-options';

const migrations = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../api/db/migrations',
);

/**
 * A listing's category is a foreign key to trades.service_categories, so a
 * trade the form offers that the database lacks fails only at publish. This
 * fails first: change Sheet1, and the migration has to follow.
 */
describe('onboarding catalogue', () => {
  it('can register under every trade the form offers, after the migrations', async () => {
    const db = new PGlite({ extensions: { pg_trgm } });
    await migrate(drizzle(db), { migrationsFolder: migrations });
    const { rows } = await db.query<{ slug: string }>(
      'select slug from trades.service_categories where is_active',
    );
    const live = new Set(rows.map((row) => row.slug));
    expect(tradeTerms.filter((term) => !live.has(term))).toEqual([]);

    // Additive: running the seed again changes nothing.
    const count = rows.length;
    for (const seed of ['0055_sheet1_service_categories.sql', '0070_sheet1_construction_contractors.sql']) {
      await db.exec(readFileSync(join(migrations, seed), 'utf8'));
    }
    const again = await db.query<{ n: number }>(
      'select count(*)::int as n from trades.service_categories where is_active',
    );
    expect(again.rows[0]!.n).toBe(count);
    await db.close();
  }, 60_000);

  it('the API accepts as a role every role the form saves as a specialization', () => {
    // A role with no expert type is saved as a specialization, and the API only counts those
    // it knows (packages/contracts/expert-roles.ts). A new Sheet1 role must be added there too.
    const saved = expertRoleChoices.filter((choice) => !choice.expertType).map((choice) => choice.value);
    expect([...saved].sort()).toEqual([...EXPERT_ROLE_SPECIALIZATIONS].sort());
  });

  it('offers every Sheet1 niche, each with something to pick', () => {
    expect(tradeNiches.length).toBeGreaterThan(20);
    expect(tradeNiches.filter((niche) => niche.choices.length === 0)).toEqual([]);
  });

  it('saves each expert role the way the expert filter looks for it', () => {
    const options = expertFilters.flatMap(({ niches }) =>
      niches.flatMap(({ options }) => options.filter((option) => !option.all)),
    );
    expect(expertRoleChoices).toHaveLength(options.length);
    for (const choice of expertRoleChoices) {
      const { expertTypes, roleSpecializations } = expertRoleFields([choice.value]);
      const saved = [...expertTypes, ...roleSpecializations].map((value) => value.toLowerCase());
      const option = options.find((o) => o.terms.includes(choice.value) || o.terms[0] === choice.label.toUpperCase())!;
      expect(option.terms.some((term) => saved.includes(term.toLowerCase()))).toBe(true);
    }
  });
});
