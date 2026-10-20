import assert from 'node:assert/strict';
import test from 'node:test';

import { PayoutsService } from './payouts.service.js';

/**
 * Rows shaped the way the driver hands them over: `bigint` columns arrive as
 * strings, which is the whole reason the service parses rather than trusting.
 */
function buildService(
  rows: Record<string, unknown>[] = [],
  holdDays = 3,
) {
  let saved: { holdDays: number; updatedBy: string } | undefined;

  const repository = {
    async holdDays() {
      return holdDays;
    },
    async setHoldDays(days: number, updatedBy: string) {
      saved = { holdDays: days, updatedBy };
      return { holdDays: days, updatedAt: new Date() };
    },
    async sellerBalances() {
      return rows;
    },
    async dueForRelease() {
      return rows;
    },
  };

  return { service: new PayoutsService(repository as never), saved: () => saved };
}

const balance = (over: Record<string, unknown> = {}) => ({
  sellerId: 'seller-1',
  sellerName: 'Sri Balaji Steel',
  awaitingDeliveryPaise: '0',
  heldPaise: '0',
  releasablePaise: '0',
  paidOutPaise: '0',
  adjustmentPaise: '0',
  ...over,
});

test('money still inside the damage window is not payable', async () => {
  // The window exists so a customer can report damage before the seller has
  // been paid. Counting held money as owed would defeat it entirely.
  const { service } = buildService([balance({ heldPaise: '4820000' })]);

  const [row] = await service.balances();

  assert.equal(row?.heldPaise, 4_820_000);
  assert.equal(row?.owedNowPaise, 0);
});

test('money for an order nobody has delivered is not even held yet', async () => {
  // The clock starts at delivery. Until then there is nothing to count down.
  const { service } = buildService([balance({ awaitingDeliveryPaise: '1240000' })]);

  const [row] = await service.balances();

  assert.equal(row?.awaitingDeliveryPaise, 1_240_000);
  assert.equal(row?.heldPaise, 0);
  assert.equal(row?.owedNowPaise, 0);
});

test('once the window closes the money becomes payable', async () => {
  const { service } = buildService([balance({ releasablePaise: '4820000' })]);

  const [row] = await service.balances();

  assert.equal(row?.owedNowPaise, 4_820_000);
});

test('money already sent is not owed a second time', async () => {
  // The failure this guards: paying a seller twice because the ledger says
  // what was earned and nothing subtracted what left.
  const { service } = buildService([
    balance({ releasablePaise: '4820000', paidOutPaise: '4820000' }),
  ]);

  const [row] = await service.balances();

  assert.equal(row?.owedNowPaise, 0);
});

test('a correction moves the balance in whichever direction it was made', async () => {
  const { service } = buildService([
    balance({ releasablePaise: '4820000', adjustmentPaise: '-120000' }),
  ]);

  const [row] = await service.balances();

  assert.equal(row?.owedNowPaise, 4_700_000);
});

test('amounts survive the driver handing them over as strings', async () => {
  // Number('') is 0 but Number(null) is also 0, and a missing column is not the
  // same as a zero balance — so the parse is explicit rather than implied.
  const { service } = buildService([balance({ releasablePaise: '90071992547409' })]);

  const [row] = await service.balances();

  assert.equal(row?.releasablePaise, 90_071_992_547_409);
});

test('a hold period is whole days, not two and a half', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.setHoldDays({ holdDays: 2.5 }, 'admin-1'), /whole number/i);
});

test('a hold longer than a season is somebody having typed 300 for 30', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.setHoldDays({ holdDays: 300 }, 'admin-1'), /0 to 90/);
});

test('a negative hold is refused rather than releasing money before delivery', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.setHoldDays({ holdDays: -1 }, 'admin-1'), /0 to 90/);
});

test('zero days is allowed — release on delivery is a real choice', async () => {
  // For a seller trusted enough to skip the window. Refusing it would mean
  // rebuilding this to express something the setting can already say.
  const { service, saved } = buildService();

  const result = await service.setHoldDays({ holdDays: 0 }, 'admin-1');

  assert.equal(result.holdDays, 0);
  assert.equal(saved()?.holdDays, 0);
});

test('who changed the hold period is recorded with the change', async () => {
  const { service, saved } = buildService();

  await service.setHoldDays({ holdDays: 5 }, 'admin-7');

  assert.equal(saved()?.updatedBy, 'admin-7');
});

test('with no settings row saved, the client is told the fallback rather than nothing', async () => {
  const { service } = buildService([], 3);

  assert.deepEqual(await service.settings(), { holdDays: 3 });
});
