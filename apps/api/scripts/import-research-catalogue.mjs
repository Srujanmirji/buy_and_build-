import { Client } from 'pg';
import fs from 'node:fs';

const CSV = '/private/tmp/claude-501/-Users-srujanmirji-Documents-BNB/fedbc502-6b75-4969-a811-1fb46f957acb/scratchpad/products-for-review.csv';
const COMMIT = process.argv.includes('--commit');

// Minimal CSV reader — the file is ours and quoting is simple.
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
  return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const rows = parseCsv(fs.readFileSync(CSV, 'utf8'));

// Brand is NOT NULL. Where the sheet gave none, try the first word of the name
// against brands we did learn, and fall back to a value that reads as a to-do
// rather than a fact.
const knownBrands = new Set(rows.map(r => r.brand).filter(Boolean));
const brandFor = (r) => {
  if (r.brand) return r.brand;
  const first = r.name.split(/\s+/)[0];
  for (const b of knownBrands) if (b.toLowerCase().startsWith(first.toLowerCase()) && first.length > 3) return b;
  return 'Unbranded';
};

// No GST rate is guessed here: rates change by notification, and a hardcoded
// one goes stale. Every row takes the column default (18%) and arrives
// inactive. The console's "Unconfirmed 18% GST" filter lists every product
// still at 18%, so check the rate there before activating one. Nothing stops
// activation at an unchecked 18%, and a product truly at 18% stays listed.

const url = fs.readFileSync('apps/api/.env', 'utf8').match(/DATABASE_URL=(.*)/)[1].trim();
const client = new Client({ connectionString: url });
await client.connect();
await client.query('BEGIN');

let inserted = 0, skipped = 0;
try {
  const before = (await client.query('select count(*)::int n from catalogue.skus')).rows[0].n;

  for (const [i, r] of rows.entries()) {
    const code = `imp-${String(i + 1).padStart(4, '0')}`;
    const res = await client.query(
      `insert into catalogue.skus
         (sku_code, name, category, brand, specification, unit, is_active)
       values ($1,$2,$3,$4,$5,$6,false)
       on conflict (sku_code) do nothing
       returning sku_code`,
      [code, r.name, r.category, brandFor(r), r.specification ?? '', (r.unit || 'unit').toLowerCase()],
    );
    res.rowCount ? inserted++ : skipped++;
  }

  const after = (await client.query('select count(*)::int n from catalogue.skus')).rows[0].n;
  const visible = await client.query(
    `select count(*)::int n from catalogue.skus where sku_code like 'imp-%' and is_active = true`);
  const unbranded = await client.query(
    `select count(*)::int n from catalogue.skus where sku_code like 'imp-%' and brand = 'Unbranded'`);

  console.log(`rows in csv        : ${rows.length}`);
  console.log(`inserted           : ${inserted}`);
  console.log(`skipped (existing) : ${skipped}`);
  console.log(`skus before/after  : ${before} -> ${after}`);
  console.log(`imported & ACTIVE  : ${visible.rows[0].n}   <- must be 0`);
  console.log(`brand 'Unbranded'  : ${unbranded.rows[0].n}`);

  if (visible.rows[0].n !== 0) throw new Error('an imported row is active — refusing');

  if (COMMIT) { await client.query('COMMIT'); console.log('\nCOMMITTED'); }
  else { await client.query('ROLLBACK'); console.log('\nDRY RUN — rolled back, nothing written'); }
} catch (e) {
  await client.query('ROLLBACK');
  console.error('ROLLED BACK:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
