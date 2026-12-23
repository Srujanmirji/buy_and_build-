import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import type { SubmitListingRequest } from '@buybuild/contracts/types';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { parseSearchQuery } from './search-query.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Posting a listing with its details, and finding it again by them, against
 * real migrations and Postgres. The filters are SQL; only SQL can test them.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const BASE: SubmitListingRequest = {
  title: 'Flat in Vidyanagar',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  relationship: 'owner',
  salePricePaise: 50_00_000_00,
};

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000031') returning id`,
  );
  const poster = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));

  return {
    pg,
    estate,
    post: (overrides: Partial<SubmitListingRequest>) =>
      estate.submit({ ...BASE, ...overrides } as SubmitListingRequest, poster),
    titles: async (filters: Parameters<EstateService['search']>[0]) =>
      (await estate.search({ city: 'Hubballi', ...filters })).items.map((item) => item.title).sort(),
  };
}

test('every detail a poster gives is saved and shown on the public page', async () => {
  const { estate, post } = await setup();

  const posted = await post({
    title: '3 BHK, Gokul Road',
    purpose: 'rent',
    salePricePaise: undefined,
    monthlyRentPaise: 25_000_00,
    bedrooms: 3,
    bathrooms: 2,
    balconies: 1,
    builtUpAreaSqft: 1450,
    carpetAreaSqft: 1100,
    furnishing: 'semi_furnished',
    propertyAgeYears: 4,
    totalFloors: 5,
    propertyFloor: 2,
    facing: 'east',
    parking: 'four_wheeler',
    amenities: ['lift', 'power_backup'],
    maintenancePaise: 2_000_00,
    securityDepositPaise: 1_00_000_00,
    isPriceNegotiable: true,
    availableFrom: '2026-11-01',
  });

  const page = await estate.findPublic(posted.listingCode);

  assert.equal(page.bedrooms, 3);
  assert.equal(page.carpetAreaSqft, 1100);
  assert.equal(page.furnishing, 'semi_furnished');
  assert.equal(page.propertyFloor, 2);
  assert.equal(page.facing, 'east');
  assert.equal(page.parking, 'four_wheeler');
  assert.deepEqual(page.amenities, ['lift', 'power_backup']);
  assert.equal(page.maintenancePaise, 2_000_00);
  assert.equal(page.securityDepositPaise, 1_00_000_00);
  assert.equal(page.isPriceNegotiable, true);
  assert.equal(page.availableFrom, '2026-11-01');
  assert.equal(page.listedBy, 'owner');
});

test('the public page says owner, agent or builder — never who', async () => {
  const { pg, estate, post } = await setup();

  for (const [relationship, listedBy] of [
    ['owner', 'owner'],
    ['authorized_agent', 'agent'],
    ['exclusive_agent', 'agent'],
    ['developer_rep', 'builder'],
  ] as const) {
    const posted = await post({ relationship });
    // An agent's or builder's listing waits for an admin; let it through.
    await pg.query(`update estate.listings set status = 'published', published_at = now() where id = $1 and status = 'pending_review'`, [posted.id]);
    const page = await estate.findPublic(posted.listingCode);

    assert.equal(page.listedBy, listedBy);
    assert.equal('relationship' in page, false);
    assert.equal('postedByUserId' in page, false);
  }
});

test('furnishing nobody gave stays unknown, and matches no furnishing filter', async () => {
  const { estate, post, titles } = await setup();
  const posted = await post({ title: 'Said nothing' });

  assert.equal((await estate.findPublic(posted.listingCode)).furnishing, null);
  assert.deepEqual(await titles({ furnishing: ['unfurnished'] }), []);
});

test('bedroom filters: exact counts, and 4 means four or more', async () => {
  const { post, titles } = await setup();
  await post({ title: 'one', bedrooms: 1 });
  await post({ title: 'two', bedrooms: 2 });
  await post({ title: 'four', bedrooms: 4 });
  await post({ title: 'six', bedrooms: 6 });
  await post({ title: 'unknown' });

  assert.deepEqual(await titles({ bedrooms: [2] }), ['two']);
  assert.deepEqual(await titles({ bedrooms: [1, 2] }), ['one', 'two']);
  assert.deepEqual(await titles({ bedrooms: [4] }), ['four', 'six']);
  assert.deepEqual(await titles({ bedrooms: [2, 4] }), ['four', 'six', 'two']);
});

test('a 1 RK is a listing with no bedroom, and a blank count is not one', async () => {
  const { post, titles } = await setup();
  await post({ title: 'rk', bedrooms: 0 });
  await post({ title: 'one', bedrooms: 1 });
  await post({ title: 'unknown' });

  assert.deepEqual(await titles({ bedrooms: [0] }), ['rk']);
  assert.deepEqual(await titles({ bedrooms: [0, 1] }), ['one', 'rk']);
});

test('several property types match any of them — a shop is commercial too', async () => {
  const { post, titles } = await setup();
  await post({ title: 'office', propertyType: 'commercial_office' });
  await post({ title: 'shop', propertyType: 'commercial_shop' });
  await post({ title: 'warehouse', propertyType: 'warehouse' });
  await post({ title: 'flat' });

  assert.deepEqual(
    await titles({ propertyType: ['commercial_office', 'commercial_shop', 'warehouse'] }),
    ['office', 'shop', 'warehouse'],
  );
  assert.deepEqual(await titles({ propertyType: ['apartment'] }), ['flat']);
});

test('parking: room for both vehicles matches either kind', async () => {
  const { post, titles } = await setup();
  await post({ title: 'bike', parking: 'two_wheeler' });
  await post({ title: 'car', parking: 'four_wheeler' });
  await post({ title: 'both', parking: 'both' });
  await post({ title: 'none', parking: 'none' });
  await post({ title: 'unsaid' });

  assert.deepEqual(await titles({ parking: 'four_wheeler' }), ['both', 'car']);
  assert.deepEqual(await titles({ parking: 'two_wheeler' }), ['bike', 'both']);
});

test('commas in the search name up to three places, any of which may match', async () => {
  const { post, titles } = await setup();
  await post({ title: 'a', localityPublic: 'Vidyanagar' });
  await post({ title: 'b', localityPublic: 'Gokul Road' });
  await post({ title: 'c', localityPublic: 'Keshwapur' });
  await post({ title: 'd', localityPublic: 'Unkal' });

  assert.deepEqual(await titles({ q: 'Vidyanagar, gokul' }), ['a', 'b']);
  assert.deepEqual(await titles({ q: ' , Keshwapur,, ' }), ['c'], 'empty pieces are ignored');
  assert.deepEqual(
    await titles({ q: 'Vidyanagar,Gokul,Keshwapur,Unkal' }),
    ['a', 'b', 'c'],
    'a fourth place is ignored',
  );
});

test('furnishing, possession, owner-only and verified each narrow the results', async () => {
  const { pg, post, titles } = await setup();
  await post({ title: 'furnished', furnishing: 'fully_furnished' });
  await post({ title: 'bare', furnishing: 'unfurnished' });
  await post({ title: 'ready', possessionStatus: 'ready' });
  await post({ title: 'building', possessionStatus: 'under_construction', reraNumber: 'PRM/KA/RERA/1' });
  await post({ title: 'by agent', relationship: 'authorized_agent' });
  const checked = await post({ title: 'checked' });
  await pg.query(`update estate.listings set is_verified = true where id = $1`, [checked.id]);

  assert.deepEqual(await titles({ furnishing: ['fully_furnished'] }), ['furnished']);
  assert.deepEqual(
    await titles({ furnishing: ['fully_furnished', 'unfurnished'] }),
    ['bare', 'furnished'],
  );
  assert.deepEqual(await titles({ possession: 'under_construction' }), ['building']);
  assert.equal((await titles({ listedBy: 'owner' })).includes('by agent'), false);
  assert.deepEqual(await titles({ verified: true }), ['checked']);
});

test('"available by" keeps earlier dates and listings that gave none', async () => {
  const { post, titles } = await setup();
  const rent = { purpose: 'rent' as const, salePricePaise: undefined, monthlyRentPaise: 15_000_00 };
  await post({ ...rent, title: 'now', availableFrom: '2026-10-01' });
  await post({ ...rent, title: 'later', availableFrom: '2026-12-15' });
  await post({ ...rent, title: 'no date' });

  assert.deepEqual(await titles({ purpose: 'rent', availableBy: '2026-10-16' }), ['no date', 'now']);
  assert.deepEqual(await titles({ purpose: 'rent', availableBy: '2026-12-31' }), [
    'later',
    'no date',
    'now',
  ]);
});

test('area: land by its plot, anything else by its built-up area', async () => {
  const { post, titles } = await setup();
  await post({ title: 'small flat', builtUpAreaSqft: 650 });
  await post({ title: 'big flat', builtUpAreaSqft: 1800 });
  // A villa on a large plot is still the size of the house.
  await post({ title: 'villa', propertyType: 'villa', builtUpAreaSqft: 1200, plotAreaSqft: 3000 });
  await post({ title: 'plot', propertyType: 'plot', plotAreaSqft: 2400 });
  await post({ title: 'no area' });

  assert.deepEqual(await titles({ minAreaSqft: 1000, maxAreaSqft: 2000 }), ['big flat', 'villa']);
  assert.deepEqual(await titles({ minAreaSqft: 2000 }), ['plot']);
  assert.deepEqual(await titles({ maxAreaSqft: 700 }), ['small flat']);
  // No bound set: a listing without an area is not hidden.
  assert.ok((await titles({})).includes('no area'));
});

test('"with photos" keeps listings with a photo; a floor plan alone is not one', async () => {
  const { pg, post, titles } = await setup();
  const withPhoto = await post({ title: 'photo' });
  const planOnly = await post({ title: 'floor plan only' });
  await post({ title: 'nothing' });
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url)
     select id, case when listing_code = $1 then 'photo' else 'floor_plan' end, '/x'
       from estate.listings where listing_code in ($1, $2)`,
    [withPhoto.listingCode, planOnly.listingCode],
  );

  assert.deepEqual(await titles({ hasPhotos: true }), ['photo']);
  assert.equal((await titles({})).length, 3);
});

test('a sale says how the title is held; a home rental cannot, commercial rent can', async () => {
  const { estate, post } = await setup();

  const shop = await post({
    title: 'Leasehold shop',
    purpose: 'rent',
    propertyType: 'commercial_shop',
    salePricePaise: undefined,
    monthlyRentPaise: 40_000_00,
    ownershipType: 'leasehold',
  });
  assert.equal((await estate.findPublic(shop.listingCode)).ownershipType, 'leasehold');

  const sale = await post({ title: 'Freehold flat', ownershipType: 'freehold' });
  assert.equal((await estate.findPublic(sale.listingCode)).ownershipType, 'freehold');
  assert.equal((await estate.findPublic((await post({ title: 'Not said' })).listingCode)).ownershipType, null);

  await assert.rejects(
    post({ purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 15_000_00, ownershipType: 'leasehold' }),
    { code: 'OWNERSHIP_FOR_SALE_ONLY' },
  );
});

test('impossible details are refused before anything is saved', async () => {
  const { post, titles } = await setup();

  await assert.rejects(post({ totalFloors: 3, propertyFloor: 5 }), {
    code: 'FLOOR_ABOVE_BUILDING',
  });
  await assert.rejects(post({ builtUpAreaSqft: 900, carpetAreaSqft: 1200 }), {
    code: 'CARPET_LARGER_THAN_BUILT_UP',
  });
  assert.deepEqual(await titles({}), []);
});

test('a row written without furnishing gets none — there is no default to claim one', async () => {
  // The old default is what made every listing say "unfurnished". Written
  // straight into the table, as any other code path would.
  const { pg } = await setup();
  const { rows: users } = await pg.query<{ id: string }>(`select id from identity.users limit 1`);

  const { rows } = await pg.query<{ furnishing: string | null }>(
    `insert into estate.listings
       (listing_code, posted_by_user_id, title, locality_public, city, state,
        property_type, purpose, relationship, sale_price_paise, status)
     values ('PROP-2026-000001', $1, 'Raw row', 'Vidyanagar', 'Hubballi', 'Karnataka',
             'apartment', 'sale', 'owner', 100, 'published')
     returning furnishing`,
    [users[0]!.id],
  );

  assert.equal(rows[0]?.furnishing, null);
});

test('a place matches the city the seller typed or the district of its pincode', async () => {
  // "Hubballi" is a city inside Dharwad district: a buyer choosing Dharwad
  // must find it through its pincode, and one typing Hubballi through its city.
  const { pg, estate } = await setup();
  const { rows: users } = await pg.query<{ id: string }>(`select id from identity.users limit 1`);
  await pg.query(
    `insert into geo.pincodes (pincode, district, state)
     values ('580020', 'DHARWAD', 'KARNATAKA'), ('560001', 'BENGALURU URBAN', 'KARNATAKA')`,
  );
  const insert = (code: string, title: string, city: string, pincode: string | null) =>
    pg.query(
      `insert into estate.listings
         (listing_code, posted_by_user_id, title, locality_public, city, state, pincode,
          property_type, purpose, relationship, sale_price_paise, status, published_at)
       values ($1, $2, $3, 'Somewhere', $4, 'Karnataka', $5,
               'apartment', 'sale', 'owner', 100, 'published', now())`,
      [code, users[0]!.id, title, city, pincode],
    );
  await insert('PROP-2026-000101', 'Typed Hubballi, Dharwad pincode', 'Hubballi', '580020');
  await insert('PROP-2026-000102', 'Typed Dharwad, no pincode', 'Dharwad', null);
  await insert('PROP-2026-000103', 'Bengaluru flat', 'Bengaluru', '560001');

  const found = async (city: string) => {
    const { items, total } = await estate.search({ city });
    return { titles: items.map((item) => item.title).sort(), total };
  };

  assert.deepEqual(await found('Dharwad'), {
    titles: ['Typed Dharwad, no pincode', 'Typed Hubballi, Dharwad pincode'],
    total: 2,
  });
  // Hubballi is filed under Dharwad district, so it finds what choosing Dharwad finds.
  assert.deepEqual(await found('hubballi'), await found('Dharwad'));
  assert.deepEqual(await found('bengaluru urban'), { titles: ['Bengaluru flat'], total: 1 });
  assert.deepEqual(await found('Mysuru'), { titles: [], total: 0 });
});

test('listings at the same price page in one fixed order, so none is skipped', async () => {
  // The app pages with limit and offset. If equal prices could come back in a
  // different order on each request, a listing could fall between two pages
  // and silently never be shown.
  const { estate, post } = await setup();
  const ids: string[] = [];
  for (let i = 0; i < 6; i++) ids.push((await post({ title: `Same price ${i}` })).id);
  const byId = [...ids].sort();

  for (const sort of ['price_low_high', 'price_high_low'] as const) {
    const paged: string[] = [];
    for (let offset = 0; offset < ids.length; offset += 2) {
      const { items } = await estate.search({ city: 'Hubballi', sort, limit: 2, offset });
      paged.push(...items.map((item) => item.id));
    }
    assert.deepEqual(paged, byId, `${sort}: every listing once, ties broken by id`);
  }
});

test('a negative or fractional limit and offset reach the database clamped, not as an error', async () => {
  const { estate, post } = await setup();
  await post({ title: 'Only one' });

  const { items } = await estate.search({ city: 'Hubballi', limit: -5, offset: -3.5 });

  assert.equal(items.length, 1);
});

test('"agent" is every agent without the Buy N Build designation, approved or not', async () => {
  const { pg, estate, titles } = await setup();
  const agents = [
    { title: 'By a designated agent', status: 'approved', designated: true },
    { title: 'By an approved agent', status: 'approved', designated: false },
    { title: 'By an agent with no application', status: null, designated: false },
  ];
  for (const [index, agent] of agents.entries()) {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ($1) returning id`,
      [`+91980000004${index}`],
    );
    const id = rows[0]!.id;
    if (agent.status) {
      await pg.query(
        `insert into identity.agent_applications (user_id, reference_number, agent_type, status, bnb_verified_at)
         values ($1, $2, 'independent_agent', $3, case when $4::boolean then now() end)`,
        [id, `AG-S${index}`, agent.status, agent.designated],
      );
    }
    await estate.submit({ ...BASE, title: agent.title, relationship: 'authorized_agent' } as SubmitListingRequest, id);
  }
  await pg.query(`update estate.listings set status = 'published', published_at = now()`);

  assert.deepEqual(await titles({ postedBy: ['agent'] }), ['By an agent with no application', 'By an approved agent']);
  assert.deepEqual(await titles({ postedBy: ['bnb_verified_agent'] }), ['By a designated agent']);
  // What stored searches and older clients send.
  assert.deepEqual(await titles(parseSearchQuery({ postedBy: 'agent_verified' })), [
    'By an agent with no application',
    'By an approved agent',
  ]);
  assert.deepEqual(await titles(parseSearchQuery({ postedBy: 'owner_verified,agent_verified,bnb_verified_agent' })), [
    'By a designated agent',
  ]);
  assert.deepEqual(parseSearchQuery({ postedBy: 'owner_unverified,owner_verified,agent_verified,bnb_verified_agent' }).postedBy, [
    'owner_unverified',
    'owner_verified',
    'bnb_verified_agent',
    'agent',
  ]);
});

test('a city finds the homes in its districts, however India Post spells them', async () => {
  const { pg, post, titles } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values
       ('560066', 'Bengaluru Urban', 'Karnataka'),
       ('562123', 'Bengaluru Rural', 'Karnataka'),
       ('380001', 'Ahmadabad', 'Gujarat'),
       ('400050', 'Mumbai Suburban', 'Maharashtra'),
       ('110092', 'East', 'Delhi'),
       ('201301', 'Gautam Buddha Nagar', 'Uttar Pradesh'),
       ('580020', 'Dharwad', 'Karnataka')`,
  );
  // The posting form fills the city with the pincode's district.
  await post({ title: 'Whitefield', city: 'Bengaluru Urban', pincode: '560066' });
  await post({ title: 'Nelamangala', city: 'Bengaluru Rural', pincode: '562123' });
  await post({ title: 'Lal Darwaja', city: 'Ahmadabad', pincode: '380001' });
  await post({ title: 'Bandra', city: 'Mumbai Suburban', pincode: '400050' });
  await post({ title: 'Shakarpur', city: 'East', pincode: '110092' });
  await post({ title: 'Noida', city: 'Gautam Buddha Nagar', pincode: '201301' });
  await post({ title: 'Hubballi', city: 'Dharwad', pincode: '580020' });

  assert.deepEqual(await titles({ city: 'Bengaluru' }), ['Nelamangala', 'Whitefield']);
  assert.deepEqual(await titles({ city: 'bangalore' }), ['Nelamangala', 'Whitefield']);
  assert.deepEqual(await titles({ city: 'Ahmedabad' }), ['Lal Darwaja']);
  assert.deepEqual(await titles({ city: 'Mumbai' }), ['Bandra']);
  assert.deepEqual(await titles({ city: 'Delhi NCR' }), ['Noida', 'Shakarpur']);
  assert.deepEqual(await titles({ city: 'Delhi' }), ['Shakarpur']);
  assert.deepEqual(await titles({ city: 'Noida' }), ['Noida']);
  assert.deepEqual(await titles({ city: 'Hubballi' }), ['Hubballi']);
});

test('a listing with a typed city and no pincode is found by the city, its other name and its district', async () => {
  const { post, titles } = await setup();
  await post({ title: 'Old spelling', city: 'Bangalore' });
  await post({ title: 'Hubli flat', city: 'Hubli' });
  await post({ title: 'Delhi flat', city: 'Delhi' });

  assert.deepEqual(await titles({ city: 'Bengaluru' }), ['Old spelling']);
  assert.deepEqual(await titles({ city: 'Bengaluru Urban' }), ['Old spelling']);
  assert.deepEqual(await titles({ city: 'Dharwad' }), ['Hubli flat']);
  assert.deepEqual(await titles({ city: 'Delhi NCR' }), ['Delhi flat']);
  // One city of the region is not the whole region.
  assert.deepEqual(await titles({ city: 'Gurugram' }), []);
  // A city nobody has listed in is still nothing, and a wildcard is not every city.
  assert.deepEqual(await titles({ city: 'Pune' }), []);
  assert.deepEqual(await titles({ city: '%' }), []);
});

test('any district of a city finds the whole city', async () => {
  const { pg, post, titles } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values
       ('500001', 'Hyderabad', 'Telangana'),
       ('500072', 'Medchal Malkajgiri', 'Telangana'),
       ('500074', 'Ranga Reddy', 'Telangana'),
       ('110001', 'New Delhi', 'Delhi'),
       ('110017', 'South', 'Delhi'),
       ('122001', 'Gurugram', 'Haryana')`,
  );
  await post({ title: 'Abids', city: 'Hyderabad', pincode: '500001' });
  await post({ title: 'Kukatpally', city: 'Medchal Malkajgiri', pincode: '500072' });
  await post({ title: 'L B Nagar', city: 'Ranga Reddy', pincode: '500074' });
  await post({ title: 'Janpath', city: 'New Delhi', pincode: '110001' });
  await post({ title: 'Malviya Nagar', city: 'South', pincode: '110017' });
  await post({ title: 'Sector 14', city: 'Gurugram', pincode: '122001' });

  assert.deepEqual(await titles({ city: 'Ranga Reddy' }), ['Abids', 'Kukatpally', 'L B Nagar']);
  assert.deepEqual(await titles({ city: 'South' }), ['Janpath', 'Malviya Nagar']);
  assert.deepEqual(await titles({ city: 'Gurugram' }), ['Sector 14']);
});

test('a city does not bring in a place of the same name in another state', async () => {
  const { pg, post, titles } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values
       ('431001', 'Aurangabad', 'Maharashtra'),
       ('431002', 'Jalna', 'Maharashtra'),
       ('824101', 'Aurangabad', 'Bihar')`,
  );
  await post({ title: 'Maharashtra', city: 'Aurangabad', pincode: '431001' });
  await post({ title: 'Just outside', city: 'Aurangabad', pincode: '431002' });
  await post({ title: 'Bihar', city: 'Aurangabad', pincode: '824101' });
  await post({ title: 'No pincode', city: 'Aurangabad' });

  assert.deepEqual(await titles({ city: 'Sambhajinagar' }), ['Just outside', 'Maharashtra', 'No pincode']);
  // The bare name says neither state, so it finds both.
  assert.deepEqual(await titles({ city: 'Aurangabad' }), [
    'Bihar',
    'Just outside',
    'Maharashtra',
    'No pincode',
  ]);
});

test('Bijapur finds the district of Chhattisgarh, not the city of Karnataka that used that name', async () => {
  const { pg, post, titles } = await setup();
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values
       ('494444', 'Bijapur', 'Chhattisgarh'),
       ('586101', 'Vijayapura', 'Karnataka')`,
  );
  await post({ title: 'Chhattisgarh', city: 'Bijapur', state: 'Chhattisgarh', pincode: '494444' });
  await post({ title: 'Karnataka', city: 'Vijayapura', pincode: '586101' });

  assert.deepEqual(await titles({ city: 'Bijapur' }), ['Chhattisgarh']);
  assert.deepEqual(await titles({ city: 'Vijayapura' }), ['Karnataka']);
});
