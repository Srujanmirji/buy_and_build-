import assert from 'node:assert/strict';
import { test } from 'node:test';

import { OrdersService } from './orders.service.js';
import type { NewOrder, OrdersRepository, SkuQuery } from './orders.repository.js';

const CEMENT = {
  id: 'sku-cement',
  offerId: 'offer-cement',
  sellerId: null as string | null,
  sellerName: null as string | null,
  commissionBp: null as number | null,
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

const STEEL = { ...CEMENT, id: 'sku-steel', offerId: 'offer-steel', skuCode: 'mat-108',
  name: 'Jindal TMT', category: 'steel' as const, pricePaise: 5400n, unit: 'kg',
  gstRateBp: 1800, minOrderQty: 1 };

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
  /** The seller's own delivery terms, and whether he reaches this address. */
  sellerTerms: {
    businessName: string;
    deliveryFeePaise: bigint | null;
    freeAbovePaise: bigint | null;
    servesPincode: boolean;
  } | null = { businessName: 'Dharwad Traders', deliveryFeePaise: null, freeAbovePaise: null, servesPincode: true },
) {
  let written: NewOrder | undefined;
  const repository = {
    async findOffersForPricing(offerIds: string[]) {
      return skus.filter((sku) => offerIds.includes(sku.offerId));
    },
    async findSellerTerms() {
      return sellerTerms;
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
    { items: [{ offerId: 'offer-cement', quantity: 5, pricePaise: 1 }], ...ADDRESS } as never,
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
        { offerId: 'offer-cement', quantity: 5 },
        { offerId: 'offer-steel', quantity: 100 },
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
    { items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS },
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
    { items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS }, 'user-1');
  const large = await service.place(
    { items: [{ offerId: 'offer-cement', quantity: 100 }], ...ADDRESS }, 'user-1');

  assert.equal(small.deliveryPaise, 25000, '₹1,900 is under ₹1,999');
  assert.equal(large.deliveryPaise, 0, '₹38,000 clears the threshold');
});

test('folds repeated lines so a split order cannot dodge the minimum quantity', async () => {
  // Cement has a minimum of 5. Five lines of one each must not pass.
  const { service } = buildService();

  const order = await service.place(
    { items: Array.from({ length: 5 }, () => ({ offerId: 'offer-cement', quantity: 1 })), ...ADDRESS },
    'user-1',
  );

  assert.equal(order.items.length, 1, 'one SKU is one line');
  assert.equal(order.items[0]?.quantity, 5);
});

test('refuses a quantity below the minimum rather than quietly raising it', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.place({ items: [{ offerId: 'offer-cement', quantity: 2 }], ...ADDRESS }, 'user-1'),
    /minimum order of 5/,
  );
});

test('refuses the whole order when an item is unknown or delisted', async () => {
  // The failure this guards: dropping the missing line, so a customer who
  // ordered two things is billed for one and never told.
  const { service, written } = buildService();

  await assert.rejects(
    () => service.place(
      { items: [{ offerId: 'offer-cement', quantity: 5 }, { offerId: 'offer-gone', quantity: 1 }], ...ADDRESS },
      'user-1',
    ),
    /no longer available/,
  );
  assert.equal(written(), undefined, 'nothing may be written when part of the order fails');
});

test('refuses an out-of-stock item', async () => {
  const { service } = buildService([{ ...CEMENT, inStock: false }]);

  await assert.rejects(
    () => service.place({ items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS }, 'user-1'),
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
    async findByRazorpayOrderForUser() {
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
    () => service.place({ items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS } as never, 'user-1'),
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
    { items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS } as never,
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
    { items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS } as never,
    'user-1',
  );

  assert.equal(order.deliveryPaise, 0);
});

test('falls back to the flat rate when no admin has set one', async () => {
  const { service } = buildService();

  const order = await service.place(
    { items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS } as never,
    'user-1',
  );

  assert.equal(order.deliveryPaise, 25_000, 'an empty rates table must not close the country');
});

/** One seller's cement, at his own price and his own rate. */
const SELLER_CEMENT = {
  ...CEMENT,
  offerId: 'offer-seller-cement',
  sellerId: 'seller-1',
  sellerName: 'Dharwad Traders',
  commissionBp: 250,
  pricePaise: 36_500n,
};

const OTHER_SELLER_STEEL = {
  ...STEEL,
  offerId: 'offer-other-steel',
  sellerId: 'seller-2',
  sellerName: 'Bangalore Traders',
  commissionBp: 300,
};

test('the commission is worked out per line and written down with the order', async () => {
  const { service, written } = buildService([SELLER_CEMENT]);

  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  const line = written()?.items[0];
  // 36,500 paise x 10 = 365,000. 2.5% of that is 9,125.
  assert.equal(line?.lineSubtotalPaise, 365_000);
  assert.equal(line?.commissionBp, 250);
  assert.equal(line?.commissionPaise, 9_125);
  assert.equal(written()?.sellerId, 'seller-1', 'the order records whose it is');
});

test('the platform takes no commission on its own stock', async () => {
  const { service, written } = buildService([CEMENT]);

  await service.place({ items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS }, 'user-1');

  assert.equal(written()?.items[0]?.commissionPaise, 0);
  assert.equal(written()?.items[0]?.commissionBp, 0);
  assert.equal(written()?.sellerId, null);
});

test('the commission is taken on the goods, not on the tax', async () => {
  const { service, written } = buildService([SELLER_CEMENT]);

  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  const line = written()?.items[0];
  // GST at 28% is 102,200, and none of it is the platform's to keep — it is
  // the government's. A cut of subtotal-plus-GST would be 11,681.
  assert.equal(line?.lineGstPaise, 102_200);
  assert.notEqual(line?.commissionPaise, 11_681);
  assert.equal(line?.commissionPaise, 9_125);
});

test('a seller with no rate set cannot be bought from', async () => {
  // Approval creates the seller; an admin sets the rate afterwards. Between
  // the two there is no answer to what the platform kept, and inventing one
  // is how a seller learns months later that he was charged a number nobody
  // agreed to.
  const { service, written } = buildService([{ ...SELLER_CEMENT, commissionBp: null }]);

  await assert.rejects(
    () => service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1'),
    /not set up to take orders/,
  );
  assert.equal(written(), undefined);
});

test('one order cannot carry two sellers', async () => {
  // Delivery is priced per seller, so a single order with two of them is a
  // lie the invoice cannot tell. The app keeps one seller per cart; this is
  // the same rule where it cannot be edited out.
  const { service, written } = buildService([SELLER_CEMENT, OTHER_SELLER_STEEL]);

  await assert.rejects(
    () =>
      service.place(
        {
          items: [
            { offerId: 'offer-seller-cement', quantity: 10 },
            { offerId: 'offer-other-steel', quantity: 4 },
          ],
          ...ADDRESS,
        },
        'user-1',
      ),
    /different sellers/,
  );
  assert.equal(written(), undefined, 'nothing may be written when the basket is refused');
});

test('a seller and the platform are still two sellers', async () => {
  const { service } = buildService([SELLER_CEMENT, STEEL]);

  await assert.rejects(
    () =>
      service.place(
        {
          items: [
            { offerId: 'offer-seller-cement', quantity: 10 },
            { offerId: 'offer-steel', quantity: 4 },
          ],
          ...ADDRESS,
        },
        'user-1',
      ),
    /different sellers/,
  );
});

test("the seller's own delivery charge is used, not the platform's", async () => {
  const { service, written } = buildService(
    [SELLER_CEMENT],
    null,
    { businessName: 'Dharwad Traders', deliveryFeePaise: 15_000n, freeAbovePaise: null, servesPincode: true },
  );

  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  // ₹150, not the platform's flat ₹250.
  assert.equal(written()?.deliveryPaise, 15_000);
});

test('a seller who delivers free is not quietly charged the platform fee', async () => {
  // Zero and "no terms set" are different answers. Reading them as the same
  // thing bills ₹250 to a customer the seller promised free delivery.
  const { service, written } = buildService(
    [SELLER_CEMENT],
    null,
    { businessName: 'Dharwad Traders', deliveryFeePaise: 0n, freeAbovePaise: null, servesPincode: true },
  );

  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  assert.equal(written()?.deliveryPaise, 0);
});

test("a seller with no terms falls back to the platform's", async () => {
  // The platform's own free-above threshold is set high here so the fee is
  // what is being asserted, rather than the threshold accidentally waiving it.
  const { service, written } = buildService(
    [SELLER_CEMENT],
    { baseFeePaise: 30_000n, freeAbovePaise: 1_000_000n, isServiceable: true },
    { businessName: 'Dharwad Traders', deliveryFeePaise: null, freeAbovePaise: null, servesPincode: true },
  );

  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  assert.equal(written()?.deliveryPaise, 30_000);
});

test('an order to an address the seller does not reach is refused', async () => {
  // The catalogue is filtered by the pincode a buyer browses from; the address
  // they type at checkout is a separate answer and can be another city. Without
  // this, browsing from Dharwad and delivering to Bangalore places an order the
  // seller only discovers he cannot fulfil when it lands.
  const { service, written } = buildService(
    [SELLER_CEMENT],
    null,
    { businessName: 'Dharwad Traders', deliveryFeePaise: null, freeAbovePaise: null, servesPincode: false },
  );

  await assert.rejects(
    () => service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1'),
    /does not deliver to 580030/,
  );
  assert.equal(written(), undefined);
});

test('a seller suspended between browsing and paying cannot be ordered from', async () => {
  const { service, written } = buildService([SELLER_CEMENT], null, null);

  await assert.rejects(
    () => service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1'),
    /no longer taking orders/,
  );
  assert.equal(written(), undefined);
});

test("the platform's own stock still uses the platform's rates", async () => {
  const { service, written } = buildService(
    [CEMENT],
    { baseFeePaise: 30_000n, freeAbovePaise: null, isServiceable: true },
  );

  await service.place({ items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS }, 'user-1');

  assert.equal(written()?.deliveryPaise, 30_000);
});

test("a seller's fee with no threshold means always, not free above the platform's", async () => {
  // Merging the two sets of terms field by field would hand the platform's
  // ₹1,999 threshold to a seller who never agreed to it — his ₹150 delivery
  // silently becoming free on a ₹3,650 order. That is the platform giving
  // away somebody else's money.
  const { service, written } = buildService(
    [SELLER_CEMENT],
    { baseFeePaise: 30_000n, freeAbovePaise: null, isServiceable: true },
    { businessName: 'Dharwad Traders', deliveryFeePaise: 15_000n, freeAbovePaise: null, servesPincode: true },
  );

  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  assert.equal(written()?.deliveryPaise, 15_000);
});

test("a seller's own free-above threshold is honoured", async () => {
  const { service, written } = buildService(
    [SELLER_CEMENT],
    null,
    { businessName: 'Dharwad Traders', deliveryFeePaise: 15_000n, freeAbovePaise: 300_000n, servesPincode: true },
  );

  // ₹3,650 is over his own ₹3,000 threshold, so delivery is free by his rule.
  await service.place({ items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS }, 'user-1');

  assert.equal(written()?.deliveryPaise, 0);
});

test('an order says who sold it', async () => {
  // The field was in the contract and in the query and simply never mapped,
  // so every order in every history read "the platform" — including one from
  // a seller whose name was sitting in the row beside it.
  const { service } = buildService([SELLER_CEMENT]);

  const order = await service.place(
    { items: [{ offerId: 'offer-seller-cement', quantity: 10 }], ...ADDRESS },
    'user-1',
  );

  assert.equal(order.sellerName, 'Dharwad Traders');
});

test("the platform's own stock says nobody, not an empty name", async () => {
  const { service } = buildService([CEMENT]);

  const order = await service.place(
    { items: [{ offerId: 'offer-cement', quantity: 5 }], ...ADDRESS },
    'user-1',
  );

  assert.equal(order.sellerName, null);
});

function buildCatalogueService() {
  const seen: { query?: SkuQuery; counted?: SkuQuery } = {};
  const repository = {
    async listActiveSkus(_pincode: string | null, query: SkuQuery) {
      seen.query = query;
      return [];
    },
    async countActiveSkus(_pincode: string | null, query: SkuQuery) {
      seen.counted = query;
      return 613;
    },
  } as unknown as OrdersRepository;

  return { service: new OrdersService(repository), seen };
}

test('the catalogue without a limit is the whole catalogue, as installed apps expect', async () => {
  const { service, seen } = buildCatalogueService();

  assert.deepEqual(await service.catalogue({}), { items: [], total: 613 });
  assert.equal(seen.query?.page, undefined);
});

test('a limit pages the catalogue and is capped at 100', async () => {
  const { service, seen } = buildCatalogueService();

  await service.catalogue({ limit: '2' });
  assert.deepEqual(seen.query?.page, { limit: 2, offset: 0 });

  await service.catalogue({ pincode: '580001', limit: '5000', offset: '40' });
  assert.deepEqual(seen.query?.page, { limit: 100, offset: 40 });
});

test('a limit or offset that is not a whole number is refused, not ignored', async () => {
  const { service } = buildCatalogueService();

  for (const [limit, offset] of [['0', undefined], ['-1', undefined], ['abc', undefined], ['2', '-3'], [undefined, '10'], [['2', '3'], undefined]]) {
    await assert.rejects(() => service.catalogue({ limit, offset }), /limit|offset/);
  }
});

test('filters reach the query, and the total counts every matching product, not the page', async () => {
  const { service, seen } = buildCatalogueService();

  await service.catalogue({
    q: '  cement ',
    category: 'cement',
    brand: 'ultratech,acc',
    inStock: 'true',
    sort: 'price_asc',
    limit: '24',
  });

  assert.deepEqual(seen.query, {
    q: 'cement',
    category: 'cement',
    brands: ['ultratech', 'acc'],
    inStock: true,
    sort: 'price_asc',
    page: { limit: 24, offset: 0 },
  });
  assert.equal(seen.counted?.page, undefined);
  assert.equal(seen.counted?.category, 'cement');
});

test('a product page and a basket ask by code and by offer', async () => {
  const { service, seen } = buildCatalogueService();

  await service.catalogue({ code: 'mat-101' });
  assert.deepEqual(seen.query?.codes, ['mat-101']);

  await service.catalogue({ offerIds: '3f1c1d6e-2222-4a4a-9b9b-000000000002' });
  assert.deepEqual(seen.query?.offerIds, ['3f1c1d6e-2222-4a4a-9b9b-000000000002']);
});

test('a malformed filter is refused, so a broken link shows an error instead of everything', async () => {
  const { service } = buildCatalogueService();

  for (const query of [
    { category: 'Cement & Co' },
    { sort: 'cheapest' },
    { brand: 'ultra tech' },
    { brand: '' },
    { code: 'mat 101' },
    { offerIds: 'not-a-uuid' },
    { offerIds: Array.from({ length: 51 }, () => '3f1c1d6e-2222-4a4a-9b9b-000000000002').join(',') },
  ]) {
    await assert.rejects(() => service.catalogue(query), { code: 'INVALID_FILTER' });
  }
});
