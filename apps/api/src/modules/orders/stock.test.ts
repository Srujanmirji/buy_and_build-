import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

/**
 * The stock rules, run against real Postgres.
 *
 * These are SQL behaviours — `greatest`, a CHECK, NULL semantics — and asserting
 * them in TypeScript would only prove what I believe Postgres does. Two of the
 * bugs in this feature were exactly that kind of belief being wrong.
 */
async function database(t: TestContext) {
  const db = new PGlite({ extensions: { pg_trgm } });
  // Each test builds its own database; one left open keeps its memory for the whole file.
  t.after(() => db.close());
  await db.exec(`
    create schema catalogue;
    create table catalogue.offers (
      id serial primary key,
      in_stock boolean not null default true,
      stock_qty integer,
      constraint offers_stock_qty_check check (stock_qty is null or stock_qty >= 0)
    );
  `);
  return db;
}

/** The statement the payment path runs, against one offer. */
async function takeStock(db: PGlite, id: number, quantity: number) {
  await db.exec(`
    update catalogue.offers
       set stock_qty = greatest(0, stock_qty - ${quantity}),
           in_stock  = greatest(0, stock_qty - ${quantity}) > 0
     where id = ${id} and stock_qty is not null;
  `);
  const rows = await db.query<{ stock_qty: number | null; in_stock: boolean }>(
    `select stock_qty, in_stock from catalogue.offers where id = ${id}`,
  );
  return rows.rows[0];
}

test('paying for goods takes them off the shelf', async (t) => {
  const db = await database(t);
  await db.exec(`insert into catalogue.offers (id, stock_qty) values (1, 40)`);

  const after = await takeStock(db, 1, 5);

  assert.equal(after?.stock_qty, 35);
  assert.equal(after?.in_stock, true);
});

test('counting to zero marks the offer out of stock, with nothing else to remember', async (t) => {
  // Two places saying the same thing is two places to disagree. The switch
  // follows the count rather than being set alongside it.
  const db = await database(t);
  await db.exec(`insert into catalogue.offers (id, stock_qty) values (1, 5)`);

  const after = await takeStock(db, 1, 5);

  assert.equal(after?.stock_qty, 0);
  assert.equal(after?.in_stock, false);
});

test('a seller who does not count is left alone', async (t) => {
  // A null count is "I do not track this", not "I have none". A fabricator
  // making to order would otherwise be marked out of stock by his first sale.
  const db = await database(t);
  await db.exec(`insert into catalogue.offers (id, stock_qty, in_stock) values (1, null, true)`);

  const after = await takeStock(db, 1, 5);

  assert.equal(after?.stock_qty, null);
  assert.equal(after?.in_stock, true);
});

test('overselling clamps at zero rather than failing the payment', async (t) => {
  // Two customers can pay for the last bag seconds apart. The second payment
  // must not fail after the money is taken — it clamps, marks the offer out of
  // stock, and leaves somebody a phone call. A refund nobody asked for is
  // worse than a call.
  const db = await database(t);
  await db.exec(`insert into catalogue.offers (id, stock_qty) values (1, 2)`);

  const after = await takeStock(db, 1, 5);

  assert.equal(after?.stock_qty, 0);
  assert.equal(after?.in_stock, false);
});

test('a negative count can never be stored, whatever the code does', async (t) => {
  // The clamp is in the statement, but a bug elsewhere must not be able to
  // write a negative. The database refuses it.
  const db = await database(t);

  await assert.rejects(
    () => db.exec(`insert into catalogue.offers (id, stock_qty) values (1, -1)`),
    /offers_stock_qty_check/,
  );
});

test('zero is a valid count — it means sold out, not untracked', async (t) => {
  const db = await database(t);
  await db.exec(`insert into catalogue.offers (id, stock_qty, in_stock) values (1, 0, false)`);

  const rows = await db.query<{ stock_qty: number }>(
    `select stock_qty from catalogue.offers where id = 1`,
  );

  assert.equal(rows.rows[0]?.stock_qty, 0);
});
