/**
 * Loads the India Post dataset into geo.pincodes.
 *
 *   node --env-file-if-exists=.env scripts/load-pincodes.mjs
 *
 * 165,627 post offices collapse to roughly 19,586 pincodes. Only the
 * de-duplicated mapping is stored: everything downstream wants
 * "pincode -> district, state, coordinates", not a row per branch office.
 *
 * Notes that cost time if ignored (see apps/api/README.md):
 *   - pincode stays TEXT. Excel and friends strip leading zeros.
 *   - latitude/longitude use the literal string 'NA' for missing, not empty.
 *   - `delivery` marks the offices that receive no deliveries at all, which is
 *     real data for "we do not serve this pincode" rather than a guess.
 */
import { createReadStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { localitiesFrom } from '../src/modules/geo/locality-names.ts';

const here = dirname(fileURLToPath(import.meta.url));
const csvPath = join(here, 'india_post_offices.csv');
const BATCH_SIZE = 1000;

if (!existsSync(csvPath)) {
  console.error(`Missing ${csvPath}. It is gitignored — download it first.`);
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. See apps/api/.env.example.');
  process.exit(1);
}

/** Minimal CSV field splitter: handles quoted fields containing commas. */
function splitCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

const toNumber = (value) => {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.toUpperCase() === 'NA') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

// India, generously bounded to include the Andamans and Lakshadweep.
const INDIA_BOUNDS = { maxLat: 38, maxLng: 98, minLat: 6, minLng: 67 };

/**
 * 230 of the 165,627 source rows carry impossible coordinates — some are
 * latitude and longitude swapped, others plainly corrupt (23724.29).
 *
 * These are dropped rather than repaired. A pincode with no coordinates is a
 * case the schema already expects and delivery pricing can fall back from; a
 * pincode with a confidently wrong coordinate quietly prices deliveries to the
 * wrong place, which is worse than admitting we do not know.
 */
function validCoordinates(latitude, longitude) {
  if (latitude === null || longitude === null) return null;
  if (latitude < INDIA_BOUNDS.minLat || latitude > INDIA_BOUNDS.maxLat) return null;
  if (longitude < INDIA_BOUNDS.minLng || longitude > INDIA_BOUNDS.maxLng) return null;
  return { latitude, longitude };
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();

const reader = createInterface({ input: createReadStream(csvPath), crlfDelay: Infinity });

let header = null;
let rowsRead = 0;
let rejectedCoordinates = 0;
/** pincode -> aggregate. Averaging the branch coordinates gives a centroid. */
const byPincode = new Map();

for await (const line of reader) {
  if (!line.trim()) continue;

  const fields = splitCsvLine(line);

  if (!header) {
    header = fields.map((name) => name.trim().toLowerCase());
    continue;
  }

  const row = Object.fromEntries(header.map((name, index) => [name, fields[index] ?? '']));
  rowsRead += 1;

  const pincode = row.pincode?.trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode ?? '')) continue;

  const rawLat = toNumber(row.latitude);
  const point = validCoordinates(rawLat, toNumber(row.longitude));
  if (rawLat !== null && point === null) rejectedCoordinates += 1;
  const latitude = point?.latitude ?? null;
  const longitude = point?.longitude ?? null;
  // 'Delivery' offices actually receive post; a pincode counts as serviceable
  // if any of its offices does.
  const isDeliverable = row.delivery?.trim().toLowerCase() === 'delivery';

  const existing = byPincode.get(pincode);
  if (existing) {
    if (latitude !== null && longitude !== null) {
      existing.latSum += latitude;
      existing.lngSum += longitude;
      existing.coordCount += 1;
    }
    existing.isDeliverable ||= isDeliverable;
    if (row.officename) existing.officeNames.push(row.officename);
    continue;
  }

  byPincode.set(pincode, {
    district: row.district?.trim() || 'Unknown',
    state: row.statename?.trim() || 'Unknown',
    latSum: latitude ?? 0,
    lngSum: longitude ?? 0,
    coordCount: latitude !== null && longitude !== null ? 1 : 0,
    isDeliverable,
    officeNames: row.officename ? [row.officename] : [],
  });
}

console.log(`read ${rowsRead.toLocaleString()} post offices -> ${byPincode.size.toLocaleString()} unique pincodes`);
console.log(`dropped ${rejectedCoordinates} impossible coordinates (kept the pincode, not the point)`);

const entries = [...byPincode.entries()];
let written = 0;

for (let offset = 0; offset < entries.length; offset += BATCH_SIZE) {
  const batch = entries.slice(offset, offset + BATCH_SIZE);
  const values = [];
  const params = [];

  batch.forEach(([pincode, data], index) => {
    const base = index * 7;
    values.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7})`);
    params.push(
      pincode,
      data.district,
      data.state,
      data.coordCount ? data.latSum / data.coordCount : null,
      data.coordCount ? data.lngSum / data.coordCount : null,
      data.isDeliverable,
      localitiesFrom(data.officeNames),
    );
  });

  // Idempotent: re-running refreshes the reference data rather than failing,
  // which matters because India Post publishes updates.
  await client.query(
    `INSERT INTO geo.pincodes (pincode, district, state, latitude, longitude, is_deliverable, localities)
     VALUES ${values.join(',')}
     ON CONFLICT (pincode) DO UPDATE SET
       district = EXCLUDED.district,
       state = EXCLUDED.state,
       latitude = EXCLUDED.latitude,
       longitude = EXCLUDED.longitude,
       is_deliverable = EXCLUDED.is_deliverable,
       localities = EXCLUDED.localities`,
    params,
  );

  written += batch.length;
  if (written % 5000 === 0 || written === entries.length) {
    console.log(`  ${written.toLocaleString()} / ${entries.length.toLocaleString()}`);
  }
}

const { rows } = await client.query(
  `SELECT count(*)::int AS total,
          count(*) FILTER (WHERE latitude IS NOT NULL)::int AS with_coords,
          count(*) FILTER (WHERE NOT is_deliverable)::int AS non_delivery,
          count(DISTINCT state)::int AS states
     FROM geo.pincodes`,
);

console.log('\ngeo.pincodes:', rows[0]);
await client.end();
