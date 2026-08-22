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
function buildService(
  skus = [CEMENT, STEEL],
  rate: {
    baseFeePaise: bigint;
    freeAbovePaise: bigint | null;
    isServiceable: boolean;
  } | null = null,
) {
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
        paymentStatus: 'unpaid' as const,
        razorpayOrderId: null,
        razorpayPaymentId: null,
        paidAt: null,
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

  const geo = {
    async findDeliveryRate() {
      return rate === null ? null : { pincode: ADDRESS.deliveryPincode, ...rate };
    },
  };

  return { service: new OrdersService(repository, geo), written: () => written };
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

/**
 * Payment. The interesting cases are all about not believing the browser.
 */
function buildPaymentService(overrides: Record<string, unknown> = {}) {
  const seen: { attached?: string; paidWith?: string } = {};
  const ORDER = {
    id: 'order-1',
    orderCode: 'BNB-2026-000001',
    status: 'placed' as const,
    paymentStatus: 'unpaid' as const,
    razorpayOrderId: null,
    razorpayPaymentId: null,
    paidAt: null,
    deliveryName: 'X', deliveryPhone: '9876543210', deliveryPincode: '580030',
    deliveryAddress: 'addr', deliverySlot: 'slot',
    subtotalPaise: 190000n, gstPaise: 53200n, deliveryPaise: 25000n, totalPaise: 268200n,
    placedAt: new Date('2026-08-18T10:00:00Z'),
    items: [],
  };

  const repository = {
    async findForUser() {
      return ORDER;
    },
    async attachRazorpayOrder(_id: string, _userId: string, razorpayOrderId: string) {
      seen.attached = razorpayOrderId;
      return ORDER;
    },
    async markPaid(_razorpayOrderId: string, razorpayPaymentId: string) {
      seen.paidWith = razorpayPaymentId;
      return { ...ORDER, paymentStatus: 'paid' as const, razorpayPaymentId, paidAt: new Date() };
    },
    ...overrides,
  } as unknown as OrdersRepository;

  return { service: new OrdersService(repository), seen };
}

test('payment is refused politely while Razorpay is not configured', async () => {
  // Merchant KYC is pending. Checkout falls back to collecting on delivery
  // rather than failing in a way that looks like a bug.
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  const { service } = buildPaymentService();

  await assert.rejects(
    () => service.startPayment('BNB-2026-000001', 'user-1'),
    /not switched on yet/,
  );
});

test('a payment the browser claims without a valid signature is refused', async () => {
  // The failure this guards: marking an order paid with a POST anyone can write.
  process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
  process.env.RAZORPAY_KEY_SECRET = 'the-real-secret';
  const { service, seen } = buildPaymentService();

  await assert.rejects(
    () =>
      service.confirmPayment(
        {
          razorpayOrderId: 'order_x',
          razorpayPaymentId: 'pay_y',
          razorpaySignature: 'deadbeef',
        },
        'user-1',
      ),
    /could not verify that payment/,
  );
  assert.equal(seen.paidWith, undefined, 'nothing may be marked paid on a bad signature');

  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
});

test('a payment that settles nothing is reported, not invented', async () => {
  // markPaid returning nothing means the callback already landed, or the
  // Razorpay order belongs elsewhere. Neither is a paid order.
  process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
  process.env.RAZORPAY_KEY_SECRET = 'the-real-secret';
  const { createHmac } = await import('node:crypto');
  const signature = createHmac('sha256', 'the-real-secret')
    .update('order_x|pay_y')
    .digest('hex');

  const { service } = buildPaymentService({
    async markPaid() {
      return null;
    },
  });

  await assert.rejects(
    () =>
      service.confirmPayment(
        { razorpayOrderId: 'order_x', razorpayPaymentId: 'pay_y', razorpaySignature: signature },
        'user-1',
      ),
    /already been recorded|does not match an order/,
  );

  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
});

test('refuses an order to a pincode we have marked unserviceable', async () => {
  // Every pincode in India used to be deliverable at a flat fee, so a Hubballi
  // warehouse would happily accept a Srinagar address for ₹250.
  const { service, written } = buildService([CEMENT, STEEL], {
    baseFeePaise: 25_000n,
    freeAbovePaise: null,
    isServiceable: false,
  });

  await assert.rejects(
    () => service.place({ items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS } as never, 'user-1'),
    /do not deliver/i,
  );
  assert.equal(written(), undefined, 'must not store an order it refused');
});

test('charges the fee an admin set for that pincode, not the flat default', async () => {
  const { service } = buildService([CEMENT, STEEL], {
    baseFeePaise: 9_900n,
    freeAbovePaise: null,
    isServiceable: true,
  });

  const order = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS } as never,
    'user-1',
  );

  assert.equal(order.deliveryPaise, 9_900);
  assert.equal(order.totalPaise, order.subtotalPaise + order.gstPaise + order.deliveryPaise);
});

test('honours a per-pincode free-delivery threshold', async () => {
  const { service } = buildService([CEMENT, STEEL], {
    baseFeePaise: 9_900n,
    freeAbovePaise: 190_000n,
    isServiceable: true,
  });

  // Five bags is ₹1,900, which clears this pincode's ₹1,900 threshold but not
  // the ₹1,999 default — so the default would have charged for delivery here.
  const order = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS } as never,
    'user-1',
  );

  assert.equal(order.deliveryPaise, 0);
});

test('falls back to the flat rate when no admin has set one', async () => {
  const { service } = buildService();

  const order = await service.place(
    { items: [{ skuId: 'sku-cement', quantity: 5 }], ...ADDRESS } as never,
    'user-1',
  );

  assert.equal(order.deliveryPaise, 25_000, 'an empty rates table must not close the country');
});
