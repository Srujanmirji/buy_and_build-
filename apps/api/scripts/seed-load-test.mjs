/**
 * Fills a staging database with published listings for a load test.
 *
 *   DATABASE_URL=<staging> node scripts/seed-load-test.mjs              # 20,000 listings
 *   DATABASE_URL=<staging> node scripts/seed-load-test.mjs --listings=50000
 *   DATABASE_URL=<staging> node scripts/seed-load-test.mjs --remove     # take them out again
 *
 * Production has no listings yet, and searching an empty table costs nothing,
 * so a load test there measures nothing. This makes a staging copy look like a
 * year of growth: most listings in a dozen metros, the rest spread across every
 * pincode with coordinates, a realistic mix of rent and sale, types and prices.
 *
 * Everything it writes is marked so it can be found and removed:
 *   - users have phones starting +999, a country code that is not assigned;
 *   - listings have codes starting LT-.
 *
 * It refuses to run against a database holding any other user. Production has
 * real users, so this cannot write there even with the wrong DATABASE_URL.
 * Needs geo.pincodes loaded first (scripts/load-pincodes.mjs).
 */
import pg from 'pg';

const SEED_PHONE_PREFIX = '+999';
const SEED_CODE_PREFIX = 'LT-';
const DEFAULT_LISTINGS = 20_000;
const DEFAULT_USERS = 500;
const MAX_LISTINGS = 500_000;
/** Share of listings placed in the metros below; the rest go anywhere. */
const METRO_SHARE = 0.7;
const METRO_DISTRICTS = [
  'BENGALURU URBAN',
  'MUMBAI',
  'MUMBAI SUBURBAN',
  'THANE',
  'PUNE',
  'HYDERABAD',
  'CHENNAI',
  'KOLKATA',
  'NEW DELHI',
  'GURUGRAM',
  'JAIPUR',
  'LUCKNOW',
  'MYSURU',
  'DHARWAD',
];

function option(name, fallback) {
  const flag = process.argv.find((argument) => argument.startsWith(`--${name}=`));
  if (!flag) return fallback;
  const value = Number.parseInt(flag.slice(name.length + 3), 10);
  if (!Number.isInteger(value) || value < 1) {
    process.stderr.write(`--${name} must be a whole number from 1.\n`);
    process.exit(1);
  }
  return value;
}

const url = process.env.DATABASE_URL;
if (!url) {
  process.stderr.write('DATABASE_URL is not set. Point it at the staging database.\n');
  process.exit(1);
}

const isRemoving = process.argv.includes('--remove');
const listingCount = Math.min(option('listings', DEFAULT_LISTINGS), MAX_LISTINGS);
const userCount = option('users', DEFAULT_USERS);

const client = new pg.Client({
  connectionString: url,
  ssl: new URL(url).hostname.endsWith('.proxy.rlwy.net')
    ? { rejectUnauthorized: false }
    : undefined,
});

/** Stops unless every user in the database is one this script made. */
async function refuseRealUsers() {
  const { rows } = await client.query(
    'select count(*)::int as real_users from identity.users where phone not like $1',
    [`${SEED_PHONE_PREFIX}%`],
  );
  if (rows[0].real_users > 0) {
    throw new Error(
      `This database has ${rows[0].real_users} real users, so it is not a staging copy. Nothing was written.`,
    );
  }
}

async function remove() {
  const listings = await client.query('delete from estate.listings where listing_code like $1', [
    `${SEED_CODE_PREFIX}%`,
  ]);
  const users = await client.query('delete from identity.users where phone like $1', [
    `${SEED_PHONE_PREFIX}%`,
  ]);
  process.stdout.write(`Removed ${listings.rowCount} listings and ${users.rowCount} users.\n`);
}

async function seedUsers() {
  await client.query(
    `insert into identity.users (phone, full_name, phone_verified_at)
     select $1 || lpad(g::text, 8, '0'), 'Load test owner ' || g, now()
     from generate_series(1, $2) as g
     on conflict (phone) do nothing`,
    [SEED_PHONE_PREFIX, userCount],
  );
}

/**
 * One INSERT … SELECT, so 20,000 rows take seconds rather than minutes.
 * `shape` picks purpose and type together, so a plot is only ever for sale
 * and a PG only ever for rent, the way the posting form allows.
 */
async function seedListings() {
  const result = await client.query(
    `with
       metro as (
         select array_agg(pincode) as codes from geo.pincodes
         where latitude is not null and district = any($3::text[])
       ),
       anywhere as (
         select array_agg(pincode) as codes from geo.pincodes where latitude is not null
       ),
       owners as (
         select array_agg(id order by phone) as ids from identity.users where phone like $5
       ),
       draws as (
         select g,
                case when random() < $4 then m.codes[1 + floor(random() * cardinality(m.codes))::int]
                     else a.codes[1 + floor(random() * cardinality(a.codes))::int] end as pincode,
                random() as kind, random() as size, random() as price, random() as extra,
                o.ids[1 + (g % cardinality(o.ids))] as owner_id
         from generate_series(1, $1) as g, metro m, anywhere a, owners o
       ),
       shape as (
         select d.*,
                case when kind < 0.45 then 'apartment'
                     when kind < 0.55 then 'builder_floor'
                     when kind < 0.62 then 'villa'
                     when kind < 0.70 then 'plot'
                     when kind < 0.78 then 'commercial_office'
                     when kind < 0.86 then 'commercial_shop'
                     else 'pg' end as property_type,
                case when kind >= 0.62 and kind < 0.70 then 'sale'
                     when kind >= 0.86 then 'rent'
                     when extra < 0.6 then 'rent'
                     else 'sale' end as purpose
         from draws d
       )
     insert into estate.listings (
       listing_code, posted_by_user_id, status, purpose, property_type, relationship,
       title, locality_public, city, state, pincode, latitude, longitude,
       bedrooms, bathrooms, built_up_area_sqft, plot_area_sqft, furnishing,
       sale_price_paise, monthly_rent_paise, pg_for, pg_room_options,
       is_verified, published_at, created_at, updated_at
     )
     select
       $2 || lpad(s.g::text, 6, '0'),
       s.owner_id,
       'published',
       s.purpose::estate.listing_purpose,
       s.property_type::estate.property_type,
       (case when s.extra < 0.6 then 'owner' else 'authorized_agent' end)::estate.owner_relationship,
       case when s.property_type in ('apartment', 'builder_floor', 'villa')
              then (1 + floor(s.size * 4))::int || ' BHK ' || replace(s.property_type, '_', ' ')
            when s.property_type = 'pg' then 'PG'
            else initcap(replace(s.property_type, '_', ' ')) end
         || ' in ' || coalesce(p.localities[1 + floor(s.extra * cardinality(p.localities))::int], initcap(p.district)),
       coalesce(p.localities[1 + floor(s.extra * cardinality(p.localities))::int], initcap(p.district)),
       initcap(p.district),
       initcap(p.state),
       p.pincode,
       p.latitude + (random() - 0.5) * 0.02,
       p.longitude + (random() - 0.5) * 0.02,
       case when s.property_type in ('apartment', 'builder_floor', 'villa') then (1 + floor(s.size * 4))::int end,
       case when s.property_type in ('apartment', 'builder_floor', 'villa') then (1 + floor(s.size * 3))::int end,
       case when s.property_type <> 'plot' then (400 + floor(s.size * 2600))::int end,
       case when s.property_type = 'plot' then (900 + floor(s.size * 4000))::int end,
       (case when s.extra < 0.4 then 'unfurnished' when s.extra < 0.8 then 'semi_furnished'
             else 'fully_furnished' end)::estate.furnishing,
       -- Rupees × 100: ₹25 lakh to ₹3 crore for sale, ₹8,000 to ₹80,000 a month for rent.
       case when s.purpose = 'sale' then ((25 + floor(s.price * 275)) * 100000 * 100)::bigint end,
       case when s.purpose = 'rent' then ((8000 + floor(s.price * 72000)) * 100)::bigint end,
       -- A PG must say who it is for and offer at least one room; nothing else may.
       case when s.property_type = 'pg' then (array['men', 'women', 'anyone'])[1 + floor(s.extra * 3)::int] end,
       case when s.property_type = 'pg'
              then jsonb_build_array(jsonb_build_object(
                     'sharing', (1 + floor(s.size * 4))::int,
                     'rentPaise', ((8000 + floor(s.price * 72000)) * 100)::bigint))
            else '[]'::jsonb end,
       s.extra < 0.3,
       now() - random() * interval '90 days',
       now() - interval '91 days',
       now()
     from shape s
     join geo.pincodes p on p.pincode = s.pincode
     on conflict (listing_code) do nothing`,
    [listingCount, SEED_CODE_PREFIX, METRO_DISTRICTS, METRO_SHARE, `${SEED_PHONE_PREFIX}%`],
  );
  return result.rowCount;
}

async function main() {
  await client.connect();
  try {
    await client.query('begin');
    await refuseRealUsers();
    if (isRemoving) {
      await remove();
    } else {
      await seedUsers();
      const added = await seedListings();
      process.stdout.write(`Added ${added} listings for ${userCount} test owners.\n`);
    }
    await client.query('commit');
    // Fresh statistics, so the planner sees 20,000 rows rather than an empty table.
    await client.query('analyze estate.listings');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
