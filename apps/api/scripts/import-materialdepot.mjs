import { Client } from 'pg';
import fs from 'node:fs';

/**
 * The 492 construction-material products filtered out of the Material Depot
 * scrape, in as INACTIVE so the client reviews before any of them is on sale.
 *
 * No price and no offer. The scrape carries Material Depot's own prices, which
 * are theirs and belong to a seller we do not have — a product with no offer
 * renders as an enquiry, which is exactly what an unreviewed product should be.
 *
 * Image URLs point at Material Depot's CDN. Fine for a review screen nobody
 * outside the office sees; NOT fine to serve. They must be replaced before any
 * of these rows goes active.
 */
const CSV = '/Users/srujanmirji/Documents/BNB-scrape/candidates.csv';
const COMMIT = process.argv.includes('--commit');

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.filter(r => r.length === head.length)
             .map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// Detected brand name -> the slug `skus.brand` must reference. Four are new;
// the rest already exist because earlier imports put them there.
const BRAND_SLUG = {
  Greenply: 'greenply', CenturyPly: 'centuryply', 'Action Tesa': 'action_tesa',
  Fevicol: 'fevicol', Merino: 'merino', Pidilite: 'pidilite',
  Weber: 'weber', Oroply: 'oroply', Bison: 'bison', Roff: 'roff',
};
const NEW_BRANDS = [
  ['weber', 'Weber'], ['oroply', 'Oroply'], ['bison', 'Bison'], ['roff', 'Roff'],
];

const rows = parseCsv(fs.readFileSync(CSV, 'utf8'));
const url = fs.readFileSync('apps/api/.env', 'utf8').match(/DATABASE_URL=(.*)/)[1].trim();
const client = new Client({ connectionString: url });
await client.connect();
await client.query('BEGIN');

try {
  const before = (await client.query('select count(*)::int n from catalogue.skus')).rows[0].n;

  for (const [slug, name] of NEW_BRANDS) {
    await client.query(
      `insert into catalogue.brands (slug, name, sort_order)
       values ($1, $2, 0) on conflict (slug) do nothing`, [slug, name]);
  }

  let inserted = 0, skipped = 0, unbranded = 0;
  for (const [i, r] of rows.entries()) {
    // "Apple" matched two flush doors and is too ambiguous to assert; those
    // and every undetected row go in as unbranded, which reads as a to-do.
    const brand = BRAND_SLUG[r.detected_brand] ?? 'unbranded';
    if (brand === 'unbranded') unbranded++;
    const unit = r.our_category === 'plywood' ? 'sheet' : 'piece';
    const res = await client.query(
      `insert into catalogue.skus
         (sku_code, name, category, brand, specification, unit, gst_rate_bp, image_url, is_active)
       values ($1,$2,$3,$4,$5,$6,1800,$7,false)
       on conflict (sku_code) do nothing returning sku_code`,
      [`md-${String(i + 1).padStart(4, '0')}`, r.name.slice(0, 300), r.our_category,
       brand, (r.specification ?? '').slice(0, 500), unit, r.image_url || null],
    );
    res.rowCount ? inserted++ : skipped++;
  }

  const after = (await client.query('select count(*)::int n from catalogue.skus')).rows[0].n;
  const live = (await client.query(
    `select count(*)::int n from catalogue.skus where sku_code like 'md-%' and is_active`)).rows[0].n;
  const withOffer = (await client.query(
    `select count(*)::int n from catalogue.offers o
       join catalogue.skus s on s.id = o.sku_id where s.sku_code like 'md-%'`)).rows[0].n;
  const activeTotal = (await client.query(
    'select count(*)::int n from catalogue.skus where is_active')).rows[0].n;

  console.log(`csv rows           : ${rows.length}`);
  console.log(`inserted           : ${inserted}`);
  console.log(`skipped (existing) : ${skipped}`);
  console.log(`brand 'unbranded'  : ${unbranded}`);
  console.log(`skus before/after  : ${before} -> ${after}`);
  console.log(`still ACTIVE       : ${activeTotal}   <- must stay 613`);
  console.log(`imported & active  : ${live}   <- must be 0`);
  console.log(`imported w/ offer  : ${withOffer}   <- must be 0`);

  if (live !== 0) throw new Error('an imported row is active — refusing');
  if (withOffer !== 0) throw new Error('an imported row has an offer — refusing');
  if (activeTotal !== 613) throw new Error(`active count moved to ${activeTotal} — refusing`);

  if (COMMIT) { await client.query('COMMIT'); console.log('\nCOMMITTED'); }
  else { await client.query('ROLLBACK'); console.log('\nDRY RUN — rolled back, nothing written'); }
} catch (e) {
  await client.query('ROLLBACK');
  console.error('ROLLED BACK:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
