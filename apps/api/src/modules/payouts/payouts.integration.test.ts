import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { PayoutsRepository } from './payouts.repository.js';
import { PayoutsService } from './payouts.service.js';

/**
 * Recording money sent to a seller, against real Postgres and the real
 * migrations. Until this existed nothing said an order had been paid, so the
 * due list never shrank and the same order could be paid twice.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

let phones = 0;
const phone = () => `+9198${String((phones += 1)).padStart(8, '0')}`;

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;
  const user = () => one(`insert into identity.users (phone) values ($1) returning id`, [phone()]);

  const buyerId = await user();
  const adminId = await user();
  const seller = async (name: string, reference: string) => {
    const owner = await user();
    const application = await one(
      `insert into identity.seller_applications (user_id, reference_number) values ($1, $2) returning id`,
      [owner, reference],
    );
    return one(
      `insert into identity.sellers (user_id, application_id, business_name) values ($1, $2, $3) returning id`,
      [owner, application, name],
    );
  };
  const sellerA = await seller('Dharwad Traders', 'BNB-SELLER-1');
  const sellerB = await seller('Hubballi Steel', 'BNB-SELLER-2');
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );

  /**
   * A paid order and the sale row markPaid writes for it. `share` is the
   * seller's part; the platform kept a tenth on top.
   */
  const order = async (
    code: string,
    share: number,
    {
      sellerId = sellerA,
      released = true,
      paymentStatus = 'paid',
    }: { sellerId?: string; released?: boolean; paymentStatus?: string } = {},
  ) => {
    const gross = share + Math.round(share / 9);
    const orderId = await one(
      `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
         delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
         total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at, delivered_at, payout_release_at)
       values ($1, $2, $3, $4, 'Asha', '9800000001', '580020', 'Dharwad', 'morning',
         $5, 0, 0, $5, $6, 'cf_' || $3, 'pay_' || $3, now() - interval '10 days',
         ${released ? `now() - interval '5 days', now() - interval '2 days'` : `now(), now() + interval '3 days'`})
       returning id`,
      [buyerId, sellerId, code, 'delivered', gross, paymentStatus],
    );
    await pg.query(
      `insert into payouts.ledger_entries
         (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
       values ($1, 'sale', $2, $3, $4, $5, 'Sale')`,
      [sellerId, share, gross, gross - share, orderId],
    );
    return orderId;
  };

  /** A refund, and its ledger row once it has succeeded. */
  const refund = async (
    orderId: string,
    sellerShare: number,
    status: 'pending' | 'succeeded' = 'succeeded',
  ) => {
    const refundRow = await one(
      `insert into orders.refunds (order_id, refund_id, amount_paise, reason, status, requested_by, settled_at)
       values ($1, $2, $3, 'Damaged', $4, $5, ${status === 'pending' ? 'null' : 'now()'}) returning id`,
      [orderId, `rf${randomUUID().slice(0, 12)}`, sellerShare, status, adminId],
    );
    if (status === 'succeeded') {
      await pg.query(
        `insert into payouts.ledger_entries
           (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, refund_id, note)
         select seller_id, 'refund', -$2::bigint, $2, 0, id, $3, 'Refund' from orders.orders where id = $1`,
        [orderId, sellerShare, refundRow],
      );
    }
  };

  const service = new PayoutsService(new PayoutsRepository(db as never));
  const record = (body: Record<string, unknown>) =>
    service.record(
      { payoutId: randomUUID(), sellerId: sellerA, reference: 'UTR0001', ...body },
      adminId,
    );
  const ledgerRows = async () =>
    Number(
      (await pg.query<{ n: string }>(`select count(*) as n from payouts.ledger_entries`)).rows[0]!
        .n,
    );
  const net = async (orderId: string) =>
    Number(
      (
        await pg.query<{ net: string }>(
          `select coalesce(sum(amount_paise), 0) as net from payouts.ledger_entries where order_id = $1`,
          [orderId],
        )
      ).rows[0]!.net,
    );
  const dueCodes = async (query: Record<string, unknown> = {}) =>
    (await service.due(query)).items.map((row) => row.orderCode);

  return {
    pg,
    service,
    record,
    order,
    refund,
    ledgerRows,
    net,
    dueCodes,
    sellerA,
    sellerB,
    adminId,
  };
}

test('a paid order leaves the due list', async () => {
  const { record, order, dueCodes, service, sellerA } = await setup();
  await order('BB-0001', 50_000);
  await order('BB-0002', 30_000);

  await record({ orderCodes: ['BB-0001'], amountPaise: 50_000 });

  assert.deepEqual(await dueCodes(), ['BB-0002']);
  const balance = (await service.balances()).find((row) => row.sellerId === sellerA);
  assert.equal(balance?.owedNowPaise, 30_000);
});

test('the same order paid twice at once is recorded exactly once', async () => {
  const { record, order, pg, ledgerRows } = await setup();
  const orderId = await order('BB-0001', 50_000);
  const before = await ledgerRows();

  const results = await Promise.allSettled([
    record({ orderCodes: ['BB-0001'], amountPaise: 50_000 }),
    record({ orderCodes: ['BB-0001'], amountPaise: 50_000 }),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(await ledgerRows(), before + 1);
  // And the database refuses a second payout row for the order on its own.
  await assert.rejects(
    pg.query(
      `insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, order_id, note)
       select seller_id, 'payout', -1, id, 'Second payout' from orders.orders where id = $1`,
      [orderId],
    ),
    /payouts_one_payout_per_order_idx/,
  );
});

test('replaying a payout id returns the same batch and writes nothing', async () => {
  const { service, order, ledgerRows, sellerA, adminId } = await setup();
  await order('BB-0001', 50_000);
  const body = {
    payoutId: randomUUID(),
    sellerId: sellerA,
    orderCodes: ['BB-0001'],
    reference: 'UTR0001',
    amountPaise: 50_000,
  };

  const first = await service.record(body, adminId);
  const rows = await ledgerRows();
  const again = await service.record(body, adminId);

  assert.equal(first.replayed, false);
  assert.equal(again.replayed, true);
  assert.deepEqual(again.batch, first.batch);
  assert.equal(await ledgerRows(), rows);
  // The same id for a different payout is a mistake, not a replay.
  await assert.rejects(service.record({ ...body, amountPaise: 49_999 }, adminId), {
    statusCode: 409,
    code: 'PAYOUT_ID_REUSED',
  });
});

test("an order still in its hold, or another seller's, is refused and nothing is written", async () => {
  const { record, order, ledgerRows, sellerB } = await setup();
  await order('BB-0001', 50_000);
  await order('BB-0002', 20_000, { released: false });
  await order('BB-0003', 20_000, { sellerId: sellerB });
  const before = await ledgerRows();

  await assert.rejects(record({ orderCodes: ['BB-0001', 'BB-0002'], amountPaise: 70_000 }), {
    statusCode: 409,
    code: 'ORDER_NOT_PAYABLE',
    detail: /BB-0002/,
  });
  await assert.rejects(record({ orderCodes: ['BB-0001', 'BB-0003'], amountPaise: 70_000 }), {
    statusCode: 409,
    code: 'ORDER_NOT_PAYABLE',
    detail: /BB-0003/,
  });
  await assert.rejects(record({ orderCodes: ['BB-9999'], amountPaise: 1 }), {
    code: 'ORDER_NOT_PAYABLE',
  });

  assert.equal(await ledgerRows(), before);
});

test('a refunded order cannot be paid, with or without a refund row', async () => {
  const { record, order, refund, ledgerRows } = await setup();
  const refunded = await order('BB-0001', 50_000);
  await refund(refunded, 50_000);
  // Refunded before #174: the payment says so, but the ledger never heard.
  await order('BB-0002', 30_000, { paymentStatus: 'refunded' });
  const before = await ledgerRows();

  await assert.rejects(record({ orderCodes: ['BB-0001'], amountPaise: 50_000 }), {
    code: 'ORDER_NOT_PAYABLE',
  });
  await assert.rejects(record({ orderCodes: ['BB-0002'], amountPaise: 30_000 }), {
    code: 'ORDER_NOT_PAYABLE',
    detail: /BB-0002/,
  });
  assert.equal(await ledgerRows(), before);
});

test('a completed refund the ledger never heard of still shows on the due list', async () => {
  const { pg, service, order, adminId } = await setup();
  // Two cases: a refund too small to write a row, and one from before refunds were recorded.
  const small = await order('BB-0001', 50_000);
  const large = await order('BB-0002', 30_000);
  for (const [orderId, refundId, amount] of [
    [small, 'rfnorow001', 1],
    [large, 'rfnorow002', 10_000],
  ]) {
    await pg.query(
      `insert into orders.refunds (order_id, refund_id, amount_paise, reason, status, requested_by, settled_at)
       values ($1, $2, $3, 'Damaged', 'succeeded', $4, now())`,
      [orderId, refundId, amount, adminId],
    );
  }

  const { items } = await service.due({});

  assert.deepEqual(
    items.map((row) => [row.orderCode, row.amountPaise, row.refundedPaise, row.commissionPaise]),
    [
      ['BB-0001', 50_000, 1, 55_556 - 1 - 50_000],
      // Nothing was taken from the seller, so the platform is out of pocket.
      ['BB-0002', 30_000, 10_000, 33_333 - 10_000 - 30_000],
    ],
  );
});

test('a correction by hand changes what is left to send, not the commission', async () => {
  const { pg, service, order, sellerA } = await setup();
  const orderId = await order('BB-0001', 50_000);
  await pg.query(
    `insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, order_id, note)
     values ($1, 'adjustment', -500, $2, 'Short delivery, agreed by phone')`,
    [sellerA, orderId],
  );

  const [row] = (await service.due({})).items;

  assert.deepEqual(
    [row?.amountPaise, row?.refundedPaise, row?.commissionPaise],
    [49_500, 0, 5_556],
  );
});

test('an order with a refund still in progress is refused', async () => {
  const { record, order, refund } = await setup();
  const orderId = await order('BB-0001', 50_000);
  await refund(orderId, 10_000, 'pending');

  await assert.rejects(record({ orderCodes: ['BB-0001'], amountPaise: 50_000 }), {
    code: 'ORDER_NOT_PAYABLE',
    detail: /refund/i,
  });
});

test('money owed back comes off the next batch, once', async () => {
  const { record, order, refund, net, service, sellerA } = await setup();
  const first = await order('BB-0001', 50_000);
  await record({ orderCodes: ['BB-0001'], amountPaise: 50_000 });
  // Refunded after the seller was paid: they owe ₹100 back.
  await refund(first, 10_000);
  await order('BB-0002', 30_000);
  // The due list says so, so the admin knows to send ₹200, not ₹300.
  const due = await service.due({ sellerId: sellerA });
  assert.equal(due.owedBackPaise, 10_000);
  assert.deepEqual(
    due.items.map((row) => [row.orderCode, row.amountPaise]),
    [['BB-0002', 30_000]],
  );
  assert.equal((await service.due()).owedBackPaise, null);

  await assert.rejects(record({ orderCodes: ['BB-0002'], amountPaise: 30_000 }), {
    statusCode: 409,
    code: 'AMOUNT_MISMATCH',
    detail: /20,000|₹200/,
  });
  const batch = await record({ orderCodes: ['BB-0002'], amountPaise: 20_000 });

  assert.deepEqual(batch.batch.nettedOrderCodes, ['BB-0001']);
  assert.equal(batch.batch.amountPaise, 20_000);
  assert.equal(await net(first), 0);
  assert.equal((await service.due({ sellerId: sellerA })).owedBackPaise, 0);

  // The next batch does not take the same ₹100 off again.
  await order('BB-0003', 40_000);
  const next = await record({ orderCodes: ['BB-0003'], amountPaise: 40_000 });
  assert.deepEqual(next.batch.nettedOrderCodes, []);
});

test('a seller who owes back more than the batch is told so, and nothing is written', async () => {
  const { record, order, refund, ledgerRows } = await setup();
  const first = await order('BB-0001', 50_000);
  await record({ orderCodes: ['BB-0001'], amountPaise: 50_000 });
  await refund(first, 40_000);
  await order('BB-0002', 10_000);
  const before = await ledgerRows();

  await assert.rejects(record({ orderCodes: ['BB-0002'], amountPaise: 10_000 }), {
    statusCode: 409,
    code: 'NOTHING_TO_PAY',
  });
  assert.equal(await ledgerRows(), before);
});

test('an amount one paisa out is refused', async () => {
  const { record, order, ledgerRows } = await setup();
  await order('BB-0001', 50_000);
  const before = await ledgerRows();

  await assert.rejects(record({ orderCodes: ['BB-0001'], amountPaise: 50_001 }), {
    code: 'AMOUNT_MISMATCH',
  });
  assert.equal(await ledgerRows(), before);
});

test('a request that is not a payout is refused before anything is read', async () => {
  const { service, adminId, sellerA } = await setup();

  for (const body of [
    {},
    {
      payoutId: 'not-a-uuid',
      sellerId: sellerA,
      orderCodes: ['BB-0001'],
      reference: 'UTR1',
      amountPaise: 1,
    },
    {
      payoutId: randomUUID(),
      sellerId: sellerA,
      orderCodes: [],
      reference: 'UTR0001',
      amountPaise: 1,
    },
    {
      payoutId: randomUUID(),
      sellerId: sellerA,
      orderCodes: ['BB-0001'],
      reference: '',
      amountPaise: 1,
    },
    {
      payoutId: randomUUID(),
      sellerId: sellerA,
      orderCodes: ['BB-0001'],
      reference: 'UTR0001',
      amountPaise: 1.5,
    },
    // Long enough only with its spaces.
    {
      payoutId: randomUUID(),
      sellerId: sellerA,
      orderCodes: ['BB-0001'],
      reference: '   ab   ',
      amountPaise: 1,
    },
    {
      payoutId: randomUUID(),
      sellerId: sellerA,
      orderCodes: ['BB-0001', ' BB-0001 '],
      reference: 'UTR0001',
      amountPaise: 1,
    },
  ]) {
    await assert.rejects(service.record(body, adminId), {
      statusCode: 400,
      code: 'INVALID_PAYOUT',
    });
  }
});

test('the due list filters by seller and pages, so row 201 can be reached', async () => {
  const { pg, service, order, sellerA, sellerB } = await setup();
  await pg.query(
    `insert into orders.orders (user_id, seller_id, order_code, status, delivery_name, delivery_phone,
       delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
       total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at, delivered_at, payout_release_at)
     select (select id from identity.users limit 1), $1, 'BB-' || lpad(n::text, 4, '0'), 'delivered',
       'Asha', '9800000001', '580020', 'Dharwad', 'morning', 1000, 0, 0, 1000, 'paid',
       'cf_' || n, 'pay_' || n,
       now() - interval '10 days', now() - interval '5 days', now() - interval '2 days' - n * interval '1 minute'
     from generate_series(1, 201) as n`,
    [sellerA],
  );
  await pg.query(
    `insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
     select seller_id, 'sale', 900, 1000, 100, id, 'Sale' from orders.orders`,
  );
  await order('BB-B001', 5_000, { sellerId: sellerB });

  const first = await service.due({ sellerId: sellerA });
  const second = await service.due({ sellerId: sellerA, page: '2' });

  assert.equal(first.total, 201);
  assert.equal(first.items.length, 200);
  assert.equal(second.items.length, 1);
  assert.equal(new Set([...first.items, ...second.items].map((row) => row.orderCode)).size, 201);
  assert.ok([...first.items, ...second.items].every((row) => row.sellerId === sellerA));
  assert.deepEqual(
    (await service.due({ sellerId: sellerB })).items.map((row) => row.orderCode),
    ['BB-B001'],
  );
});

test('ids in upper case are the same ids', async () => {
  const { service, order, adminId, sellerA } = await setup();
  await order('BB-0001', 50_000);
  const payoutId = randomUUID();
  const body = {
    payoutId: payoutId.toUpperCase(),
    sellerId: sellerA.toUpperCase(),
    orderCodes: ['BB-0001'],
    reference: 'UTR0001',
    amountPaise: 50_000,
  };

  const first = await service.record(body, adminId);
  assert.equal(first.batch.payoutId, payoutId);
  assert.equal((await service.record({ ...body, payoutId }, adminId)).replayed, true);
  assert.equal((await service.due({ sellerId: sellerA.toUpperCase() })).total, 0);
});

test('a seller filter that is not one seller id is refused', async () => {
  const { service, sellerA, sellerB } = await setup();

  for (const sellerId of ['nope', [sellerA, sellerB]]) {
    await assert.rejects(service.due({ sellerId }), { statusCode: 400, code: 'INVALID_FILTER' });
  }
});

test("a seller's statement holds only their own entries, newest first", async () => {
  const { service, order, sellerA, sellerB } = await setup();
  await order('BB-0001', 50_000);
  await order('BB-0002', 30_000, { sellerId: sellerB });
  await order('BB-0003', 20_000);

  const statement = await service.statement(sellerA);

  assert.deepEqual(
    statement.items.map((entry) => entry.orderCode).sort(),
    ['BB-0001', 'BB-0003'],
  );
  assert.equal(statement.total, 2);
  const sale = statement.items.find((entry) => entry.orderCode === 'BB-0001')!;
  assert.equal(sale.entryType, 'sale');
  assert.equal(sale.amountPaise, 50_000);
  assert.equal(sale.grossPaise, 55_556);
  assert.equal(sale.commissionPaise, 5_556);
  // And the balance is theirs too, whichever seller sorts first.
  assert.equal(statement.summary.owedNowPaise, 70_000);
  assert.equal((await service.statement(sellerB)).summary.owedNowPaise, 30_000);
});

test("the statement summary is the admin balances row for that seller", async () => {
  const { service, order, refund, record, sellerA } = await setup();
  const paidOrder = await order('BB-0001', 50_000);
  await order('BB-0002', 30_000);
  await order('BB-0003', 40_000, { released: false });
  await refund(paidOrder, 10_000);
  await record({ orderCodes: ['BB-0002'], amountPaise: 30_000 });

  const statement = await service.statement(sellerA);
  const { sellerId: _id, sellerName: _name, ...row } = (await service.balances()).find(
    (balance) => balance.sellerId === sellerA,
  )!;

  assert.deepEqual(statement.summary, row);
  assert.equal(statement.summary.heldPaise, 40_000);
  assert.ok(statement.nextReleaseAt !== null && new Date(statement.nextReleaseAt) > new Date());
});

test('a refund and a payout each appear and move what is owed now', async () => {
  const { service, order, refund, record, sellerA } = await setup();
  const orderId = await order('BB-0001', 50_000);
  assert.equal((await service.statement(sellerA)).summary.owedNowPaise, 50_000);

  await refund(orderId, 10_000);
  const afterRefund = await service.statement(sellerA);
  assert.equal(afterRefund.summary.owedNowPaise, 40_000);
  assert.ok(afterRefund.items.some((entry) => entry.entryType === 'refund' && entry.amountPaise === -10_000));

  await record({ orderCodes: ['BB-0001'], amountPaise: 40_000 });
  const afterPayout = await service.statement(sellerA);
  assert.equal(afterPayout.summary.owedNowPaise, 0);
  assert.equal(afterPayout.summary.paidOutPaise, 40_000);
  assert.ok(afterPayout.items.some((entry) => entry.entryType === 'payout' && entry.amountPaise === -40_000));
});

test('a seller with no entries gets an empty statement of zeros', async () => {
  const { service, sellerB } = await setup();

  const statement = await service.statement(sellerB);

  assert.deepEqual(statement.items, []);
  assert.equal(statement.total, 0);
  assert.equal(statement.summary.owedNowPaise, 0);
  assert.equal(statement.nextReleaseAt, null);
});

test('the statement pages through entries', async () => {
  const { service, order, sellerA } = await setup();
  for (let n = 1; n <= 3; n += 1) await order(`BB-000${n}`, 10_000 * n);

  const first = await service.statement(sellerA, { page: '1', limit: '2' });
  const second = await service.statement(sellerA, { page: '2', limit: '2' });

  assert.equal(first.items.length, 2);
  assert.equal(second.items.length, 1);
  assert.equal(first.total, 3);
  assert.deepEqual(
    [...first.items, ...second.items].map((entry) => entry.orderCode).sort(),
    ['BB-0001', 'BB-0002', 'BB-0003'],
  );
  assert.equal((await service.statement(sellerA, { limit: '5000' })).limit, 100);
});

test('the next release date skips a held order that was fully refunded', async () => {
  const { service, order, refund, pg, sellerA } = await setup();
  const refunded = await order('BB-0001', 50_000, { released: false });
  await order('BB-0002', 30_000, { released: false });
  await pg.query(`update orders.orders set payout_release_at = now() + interval '1 day' where id = $1`, [
    refunded,
  ]);
  await refund(refunded, 50_000);

  const statement = await service.statement(sellerA);

  assert.equal(statement.summary.heldPaise, 30_000);
  const days = (new Date(statement.nextReleaseAt!).getTime() - Date.now()) / 86_400_000;
  assert.ok(days > 2 && days < 4, `next release in ${days} days, expected about 3`);
});
