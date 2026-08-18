import assert from 'node:assert/strict';
import { test } from 'node:test';

import { OrdersService } from './orders.service.js';
import type { NewOrder, OrdersRepository } from './orders.repository.js';

const CEMENT = {
  id: 'sku-cement',
  skuCode: 'mat-101',
  name: 'UltraTech Super Cement',
  category: 'cement' as const,
  brand: 'UltraTech',
  specification: '50kg bag',
  pricePaise: 38000n,
  mrpPaise: 42000n,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  minOrderQty: 5,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const STEEL = { ...CEMENT, id: 'sku-steel', skuCode: 'mat-108', name: 'Jindal TMT',
  category: 'steel' as const, pricePaise: 5400n, unit: 'kg', gstRateBp: 1800, minOrderQty: 1 };

const ADDRESS = {
  deliveryName: 'Rajesh Kumar',
  deliveryPhone: '9876543210',
  deliveryPincode: '580030',
  deliveryAddress: 'Plot 42, Gokul Road, Hubballi',
  deliverySlot: 'Tomorrow 9am-12pm',
};

/** Captures what the service asked the database to store. */
function buildService(skus = [CEMENT, STEEL]) {
  let written: NewOrder | undefined;
  const repository = {
    async findSkusForPricing(ids: string[]) {
      return skus.filter((sku) => ids.includes(sku.id));
    },
    async create(input: NewOrder) {
      written = input;
      return {
        id: 'order-1',
        orderCode: 'BNB-2026-000001',
        status: 'placed' as const,
        deliveryName: input.deliveryName,
        deliveryPhone: input.deliveryPhone,
        deliveryPincode: input.deliveryPincode,
        deliveryAddress: input.deliveryAddress,
        deliverySlot: input.deliverySlot,
        subtotalPaise: BigInt(input.subtotalPaise),
        gstPaise: BigInt(input.gstPaise),
        deliveryPaise: BigInt(input.deliveryPaise),
        totalPaise: BigInt(input.totalPaise),
        placedAt: new Date('2026-08-18T10:00:00Z'),
        items: input.items.map((item) => ({
          orderId: 'order-1',
          ...item,
          unitPricePaise: BigInt(item.unitPricePaise),
          lineSubtotalPaise: BigInt(item.lineSubtotalPaise),
          lineGstPaise: BigInt(item.lineGstPaise),
        })),
      };
    },
  } as unknown as OrdersRepository;

  return { service: new OrdersService(repository), written: () => written };
}

test('prices from the catalogue, ignoring anything the client might send', async () => {
  const { service, written } = buildService();

  // The extra fields are what an attacker would add by hand. The contract
  // strips them; this asserts the service would not honour them anyway.
  const order = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 5, pricePaise: 1 }], ...ADDRESS } as never,
    'user-1',
  );

  assert.equal(order.items[0]?.unitPricePaise, 38000, 'must bill the catalogue price, not 1 paisa');
  assert.equal(order.subtotalPaise, 190000);
  assert.equal(written()?.subtotalPaise, 190000);
});

test('taxes each line at its own GST rate', async () => {
  // The browser applies a flat 18% to everything. Cement is 28%, so a single
  // basket-wide rate under-collects on every bag.
  const { service } = buildService();

  const order = await service.place(
    { items: [
        { skuId: 'sku-cement', quantity: 5 },
        { skuId: 'sku-steel', quantity: 100 },
      ], ...ADDRESS },
    'user-1',
  );

  const cement = order.items.find((i) => i.skuCode === 'mat-101');
  const steel = order.items.find((i) => i.skuCode === 'mat-108');

  assert.equal(cement?.lineGstPaise, 53200, '₹1,900 at 28%');
  assert.equal(steel?.lineGstPaise, 97200, '₹5,400 at 18%');
  assert.equal(order.gstPaise, 150400);
});

test('the total always equals the sum of its parts', async () => {
  const { service } = buildService();

  const order = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS },
    'user-1',
  );

  assert.equal(
    order.totalPaise,
    order.subtotalPaise + order.gstPaise + order.deliveryPaise,
    'a total that disagrees with its own breakdown loses the customer',
  );
});

test('charges delivery below the free threshold and not above it', async () => {
  const { service } = buildService();

  const small = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS }, 'user-1');
  const large = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 100 }], ...ADDRESS }, 'user-1');

  assert.equal(small.deliveryPaise, 25000, '₹1,900 is under ₹1,999');
  assert.equal(large.deliveryPaise, 0, '₹38,000 clears the threshold');
});

test('folds repeated lines so a split order cannot dodge the minimum quantity', async () => {
  // Cement has a minimum of 5. Five lines of one each must not pass.
  const { service } = buildService();

  const order = await service.place(
    { items: Array.from({ length: 5 }, () => ({ skuId: 'sku-cement', quantity: 1 })), ...ADDRESS },
    'user-1',
  );

  assert.equal(order.items.length, 1, 'one SKU is one line');
  assert.equal(order.items[0]?.quantity, 5);
});

test('refuses a quantity below the minimum rather than quietly raising it', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.place({ items: [{ skuId: 'sku-cement', quantity: 2 }], ...ADDRESS }, 'user-1'),
    /minimum order of 5/,
  );
});

test('refuses the whole order when an item is unknown or delisted', async () => {
  // The failure this guards: dropping the missing line, so a customer who
  // ordered two things is billed for one and never told.
  const { service, written } = buildService();

  await assert.rejects(
    () => service.place(
      { items: [{ skuId: 'sku-cement', quantity: 5 }, { skuId: 'sku-gone', quantity: 1 }], ...ADDRESS },
      'user-1',
    ),
    /no longer available/,
  );
  assert.equal(written(), undefined, 'nothing may be written when part of the order fails');
});

test('refuses an out-of-stock item', async () => {
  const { service } = buildService([{ ...CEMENT, inStock: false }]);

  await assert.rejects(
    () => service.place({ items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS }, 'user-1'),
    /out of stock/,
  );
});
