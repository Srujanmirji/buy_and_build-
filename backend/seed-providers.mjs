/**
 * Seeds trades.providers from the four providers the services page shows.
 *
 * Same purpose as the catalogue seed: give the server real rows so the
 * directory can be driven by the database instead of hard-coded cards. These
 * are the client's demo providers, not real businesses — replace them before
 * launch, which is why every one is seeded unverified.
 *
 * Idempotent on listing_code.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

/** The fixtures carry a locality but no pincode; these are their real ones. */
const PINCODE_BY_LOCALITY = {
  Keshwapur: '580023',
  'Deshpande Nagar': '580029',
  Vidyanagar: '580021',
  'Gokul Road': '580030',
};
const DEFAULT_PINCODE = '580020';

const CATEGORY = {
  Architects: 'architects',
  Plumbers: 'plumbers',
  Electricians: 'electricians',
  Contractors: 'contractors',
};

const source = readFileSync(
  new URL('../frontend/src/features/services/fixtures.ts', import.meta.url),
  'utf8',
);

const parsed = [...source.matchAll(/\{\s*id: '(srv-[^']+)'[\s\S]*?\n  \}/g)].map(([block, id]) => {
  const f = (key) => block.match(new RegExp(`${key}: '([^']*)'`))?.[1];
  const n = (key) => Number(block.match(new RegExp(`${key}: (\\d+)`))?.[1] ?? 0);
  return {
    listingCode: id,
    businessName: f('name'),
    category: CATEGORY[f('category')],
    locality: f('locality'),
    city: f('city'),
    ratingSum: n('ratingSum'),
    ratingCount: n('ratingCount'),
    experienceYears: n('experienceYears'),
    projectsCompleted: n('projectsCompleted'),
    // A pincode is what ties a provider to a district, and the district is what
    // the location picker offers. Without one, choosing "Dharwad" finds nobody
    // in Hubballi — the city sits inside that district but nothing says so.
    pincode: PINCODE_BY_LOCALITY[f('locality')] ?? DEFAULT_PINCODE,
  };
});

const bad = parsed.filter((p) => !p.category || !p.businessName || !p.city);
if (bad.length) {
  console.error('Refusing to seed: could not parse', bad.map((p) => p.listingCode));
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_PUBLIC_URL ?? process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await client.connect();

// providers.posted_by_user_id is NOT NULL, so these need an owner. The oldest
// account stands in; a real provider signs up and owns their own row.
const {
  rows: [owner],
} = await client.query('select id from identity.users order by created_at limit 1');
if (!owner) {
  console.error('No users exist yet — a provider row needs an owner.');
  process.exit(1);
}

for (const p of parsed) {
  await client.query(
    `insert into trades.providers
       (listing_code, posted_by_user_id, status, business_name, category, locality, city,
        experience_years, projects_completed, rating_sum, rating_count, is_verified,
        pincode, published_at)
     values ($1,$2,'published',$3,$4,$5,$6,$7,$8,$9,$10,false,$11,now())
     on conflict (listing_code) do update set
       business_name = excluded.business_name, category = excluded.category,
       locality = excluded.locality, city = excluded.city,
       experience_years = excluded.experience_years,
       projects_completed = excluded.projects_completed,
       rating_sum = excluded.rating_sum, rating_count = excluded.rating_count,
       pincode = excluded.pincode, status = 'published', updated_at = now()`,
    [p.listingCode, owner.id, p.businessName, p.category, p.locality, p.city,
     p.experienceYears, p.projectsCompleted, p.ratingSum, p.ratingCount, p.pincode],
  );
}

const {
  rows: [{ count }],
} = await client.query("select count(*) from trades.providers where status = 'published'");
console.log(`seeded ${parsed.length} providers; ${count} published`);
await client.end();
