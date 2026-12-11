import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ConflictError } from '../../platform/http/app-error.js';
import { OrdersService } from './orders.service.js';
import type { NewOrder, OrdersRepository } from './orders.repository.js';

/**
 * The checkout quote is the order's own pricing, run without writing it.
 *
 * Every case here quotes a basket and then places the same basket, and the two
 * have to agree to the paisa: a buyer shown one delivery charge and billed
 * another has been misled, whichever number was right.
 */

const OFFER = {
  id: 'sku-cement',
  offerId: 'offer-cement',
  sellerId: 'seller-1' as string | null,
  sellerName: 'Dharwad Traders' as string | null,
  commissionBp: 500 as number | null,
  skuCode: 'mat-101',
  name: 'UltraTech Super Cement',
  pricePaise: 40000n,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  stockQty: 100 as number | null,
  minOrderQty: 1,
};

const ADDRESS = {
  deliveryName: 'Rajesh Kumar',
  deliveryPhone: '9876543210',
  deliveryAddress: 'Plot 42, Gokul Road, Hubballi',
  deliverySlot: 'Tomorrow 9am-12pm',
};

type Offer = typeof OFFER;
interface Rate {
  baseFeePaise: bigint;
  freeAbovePaise: bigint | null;
  isServiceable: boolean;
}
interface Terms {
  businessName: string;
  deliveryFeePaise: bigint | null;
  freeAbovePaise: bigint | null;
  servesPincode: boolean;
}

const SELLER: Terms = {
  businessName: 'Dharwad Traders',
  deliveryFeePaise: null,
  freeAbovePaise: null,
  servesPincode: true,
};

function buildService({
  offers = [OFFER] as Offer[],
  rate = null as Rate | null,
  terms = SELLER as Terms | null,
} = {}) {
  let writes = 0;
  const repository = {
    async findOffersForPricing(offerIds: string[]) {
      return offers.filter((offer) => offerIds.includes(offer.offerId));
    },
    async findSellerTerms() {
      return terms;
    },
    async create(input: NewOrder) {
      writes += 1;
      return {
        id: 'order-1',
        orderCode: 'BNB-2026-000001',
        status: 'placed' as const,
        paymentStatus: 'unpaid' as const,
        gatewayOrderId: null,
        gatewayPaymentId: null,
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
        placedAt: new Date('2026-12-11T10:00:00Z'),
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
    async findDeliveryRate(pincode: string) {
      return rate === null ? null : { pincode, ...rate };
    },
  };
  return { service: new OrdersService(repository, geo), writes: () => writes };
}

/** Quotes, then places the same basket, and returns both. */
async function quoteThenPlace(setup: Parameters<typeof buildService>[0], quantity: number) {
  const { service, writes } = buildService(setup);
  const basket = { items: [{ offerId: 'offer-cement', quantity }], deliveryPincode: '580020' };

  const quote = await service.quote(basket);
  assert.equal(writes(), 0, 'a quote writes nothing');
  const order = await service.place({ ...basket, ...ADDRESS }, 'user-1');

  return { quote, order };
}

function assertAgrees(
  quote: Awaited<ReturnType<OrdersService['quote']>>,
  order: Awaited<ReturnType<OrdersService['place']>>,
) {
  assert.deepEqual(quote, {
    sellerName: order.sellerName,
    subtotalPaise: order.subtotalPaise,
    gstPaise: order.gstPaise,
    deliveryPaise: order.deliveryPaise,
    totalPaise: order.totalPaise,
  });
}

const CASES: {
  name: string;
  setup: Parameters<typeof buildService>[0];
  quantity: number;
  deliveryPaise: number;
}[] = [
  {
    name: 'a seller fee with a threshold, below it',
    setup: { terms: { ...SELLER, deliveryFeePaise: 15000n, freeAbovePaise: 200000n } },
    quantity: 4, // ₹1,600
    deliveryPaise: 15000,
  },
  {
    name: 'a seller fee with a threshold, exactly at it',
    setup: { terms: { ...SELLER, deliveryFeePaise: 15000n, freeAbovePaise: 200000n } },
    quantity: 5, // ₹2,000
    deliveryPaise: 0,
  },
  {
    name: 'a seller fee with no threshold, on a large basket',
    setup: { terms: { ...SELLER, deliveryFeePaise: 15000n, freeAbovePaise: null } },
    quantity: 100, // ₹40,000
    deliveryPaise: 15000,
  },
  {
    name: 'a seller who delivers for ₹0',
    setup: { terms: { ...SELLER, deliveryFeePaise: 0n, freeAbovePaise: null } },
    quantity: 1,
    deliveryPaise: 0,
  },
  {
    name: 'the pincode’s own rate',
    setup: { rate: { baseFeePaise: 9900n, freeAbovePaise: 500000n, isServiceable: true } },
    quantity: 2,
    deliveryPaise: 9900,
  },
  {
    name: 'no rate for the pincode, below ₹1,999',
    setup: {},
    quantity: 4, // ₹1,600
    deliveryPaise: 25000,
  },
  {
    name: 'no rate for the pincode, at ₹1,999',
    setup: { offers: [{ ...OFFER, pricePaise: 199900n }] },
    quantity: 1,
    deliveryPaise: 0,
  },
  {
    name: 'the platform’s own stock, with no seller',
    setup: {
      offers: [{ ...OFFER, sellerId: null, sellerName: null, commissionBp: null }],
      terms: null,
    },
    quantity: 2,
    deliveryPaise: 25000,
  },
];

for (const { name, setup, quantity, deliveryPaise } of CASES) {
  test(`the quote is what the order charges: ${name}`, async () => {
    const { quote, order } = await quoteThenPlace(setup, quantity);

    assert.equal(quote.deliveryPaise, deliveryPaise);
    assert.equal(quote.totalPaise, quote.subtotalPaise + quote.gstPaise + deliveryPaise);
    assertAgrees(quote, order);
  });
}

test('a quote names the seller and carries no commission', async () => {
  const { quote } = await quoteThenPlace({}, 2);

  assert.equal(quote.sellerName, 'Dharwad Traders');
  assert.deepEqual(Object.keys(quote).sort(), [
    'deliveryPaise',
    'gstPaise',
    'sellerName',
    'subtotalPaise',
    'totalPaise',
  ]);
});

const REFUSALS: {
  code: string;
  setup: Parameters<typeof buildService>[0];
  items?: { offerId: string; quantity: number }[];
}[] = [
  {
    code: 'MIXED_SELLERS',
    setup: { offers: [OFFER, { ...OFFER, offerId: 'offer-other', sellerId: 'seller-2' }] },
    items: [
      { offerId: 'offer-cement', quantity: 1 },
      { offerId: 'offer-other', quantity: 1 },
    ],
  },
  {
    code: 'PINCODE_NOT_SERVICEABLE',
    setup: { rate: { baseFeePaise: 0n, freeAbovePaise: null, isServiceable: false } },
  },
  { code: 'SELLER_DOES_NOT_SERVE', setup: { terms: { ...SELLER, servesPincode: false } } },
  { code: 'SELLER_UNAVAILABLE', setup: { terms: null } },
  { code: 'SELLER_NOT_READY', setup: { offers: [{ ...OFFER, commissionBp: null }] } },
  { code: 'SKU_UNAVAILABLE', setup: { offers: [] } },
  { code: 'SKU_OUT_OF_STOCK', setup: { offers: [{ ...OFFER, inStock: false }] } },
  { code: 'NOT_ENOUGH_STOCK', setup: { offers: [{ ...OFFER, stockQty: 1 }] } },
  { code: 'BELOW_MINIMUM_QUANTITY', setup: { offers: [{ ...OFFER, minOrderQty: 5 }] } },
];

for (const { code, setup, items } of REFUSALS) {
  test(`a quote is refused as the order would be: ${code}`, async () => {
    const { service, writes } = buildService(setup);
    const basket = {
      items: items ?? [{ offerId: 'offer-cement', quantity: 2 }],
      deliveryPincode: '580020',
    };
    const refused = (error: unknown) =>
      error instanceof ConflictError && (error as ConflictError & { code: string }).code === code;

    await assert.rejects(service.quote(basket), refused);
    await assert.rejects(service.place({ ...basket, ...ADDRESS }, 'user-1'), refused);
    assert.equal(writes(), 0);
  });
}
