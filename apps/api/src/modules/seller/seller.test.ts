import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { randomBytes } from 'node:crypto';

import { openPan } from '../identity/identity-numbers.js';
import { SellerService } from './seller.service.js';

// PANs are sealed under this; a real deployment sets its own.
process.env.IDENTITY_NUMBER_KEY = randomBytes(32).toString('base64');
import type { NewSellerApplication } from './seller.repository.js';

/** A catalogue product, by its id; the fake repository knows it. */
const CEMENT_ID = '11111111-1111-4111-8111-111111111111';

const FULL_APPLICATION = {
  selling: { selectedTypes: ['materials'], materialSubRole: 'Wholesaler' },
  identity: {
    fullName: 'Robert Sterling',
    aadhaarNumber: '1234 5678 4921',
    panNumber: 'ABCDE1234F',
    residentialAddress: 'Flat 402, Gokul Road, Hubballi',
    documents: { aadhaarProof: { name: 'Aadhaar_Front.pdf' } },
  },
  business: { businessName: 'Sterling Materials LLP', gstin: '29AAAAA0000A1Z5' },
  bank: { accountNumber: '9876543210008890', ifscCode: 'HDFC0000123', accountHolderName: 'Sterling' },
  declarations: { accurateInfo: true },
  listing: { pincodes: ['580020'], offers: [{ skuId: CEMENT_ID, pricePaise: 36500 }] },
};

function buildService(
  existing: { status: string } | null = { status: 'submitted' },
  seller: {
    id: string;
    businessName: string;
    status: string;
    commissionBp: number | null;
    deliveryFeePaise: bigint | null;
    freeAbovePaise: bigint | null;
  } | null = {
    id: 'seller-1',
    businessName: 'Dharwad Traders',
    status: 'active',
    commissionBp: 250,
    deliveryFeePaise: null,
    freeAbovePaise: null,
  },
) {
  let stored: NewSellerApplication | undefined;
  let reviewed: Record<string, unknown> | undefined;
  let savedOffer: Record<string, unknown> | undefined;
  let savedDelivery: Record<string, unknown> | undefined;
  let pincodes: string[] = [];

  const repository = {
    async findForUser() {
      return null;
    },
    async findById() {
      return existing === null
        ? null
        : { id: 'app-1', userId: 'user-1', referenceNumber: 'BNB-SELLER-1', businessName: 'X', ...existing };
    },
    async review(input: Record<string, unknown>) {
      reviewed = input;
      return {
        id: 'app-1',
        referenceNumber: 'BNB-SELLER-1',
        status: input.status,
        reviewerFeedback: input.reviewerFeedback,
      };
    },
    async listForReview() {
      return [];
    },
    async submit(input: NewSellerApplication) {
      stored = input;
      return { ...input, status: 'submitted', reviewerFeedback: null } as never;
    },
    async findSellerForUser() {
      return seller;
    },
    async listPincodes() {
      return pincodes;
    },
    async listOffers() {
      return [];
    },
    async replacePincodes(_sellerId: string, next: string[]) {
      pincodes = next;
      return next;
    },
    async findProducts(ids: string[]) {
      return ids
        .filter((id) => id === 'sku-cement' || id === CEMENT_ID)
        .map((id) => ({ id, name: 'OPC 53 Cement', unit: 'bag' }));
    },
    async saveOffer(input: Record<string, unknown>) {
      savedOffer = input;
      return { id: 'offer-1', skuId: String(input.skuId) };
    },
    async setCommission(sellerId: string, commissionBp: number) {
      return { id: sellerId, businessName: 'Dharwad Traders', commissionBp };
    },
    async setDeliveryTerms(
      _sellerId: string,
      input: { deliveryFeePaise: number | null; freeAbovePaise: number | null },
    ) {
      savedDelivery = input;
      return {
        deliveryFeePaise: input.deliveryFeePaise === null ? null : BigInt(input.deliveryFeePaise),
        freeAbovePaise: input.freeAbovePaise === null ? null : BigInt(input.freeAbovePaise),
      };
    },
  };

  return {
    // Storage is unused by everything in this file; the document tests live in
    // seller-documents.test.ts with a fake that records what it was given.
    service: new SellerService(repository as never, {} as never),
    stored: () => stored,
    reviewed: () => reviewed,
    savedOffer: () => savedOffer,
    savedDelivery: () => savedDelivery,
  };
}

test('stores only the last four digits of an Aadhaar number', async () => {
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(stored()?.aadhaarLast4, '4921');
  assert.equal(
    JSON.stringify(stored()).includes('12345678'),
    false,
    'the full Aadhaar must appear nowhere in what is stored',
  );
});

test('stores only the last four digits of a bank account', async () => {
  // Seller payouts do not exist, so a full account number would be something
  // valuable that nothing reads.
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(stored()?.bankAccountLast4, '8890');
  assert.equal(JSON.stringify(stored()).includes('9876543210'), false);
});

test('keeps no uploaded document anywhere', async () => {
  // There is no file storage, so a document reference would point at nothing.
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(JSON.stringify(stored()).includes('Aadhaar_Front.pdf'), false);
});

test('refuses to let an applicant set their own status', async () => {
  const { service, stored } = buildService();

  await service.submit(
    { ...FULL_APPLICATION, status: 'approved', userId: 'someone-else' } as never,
    'user-1',
    'BNB-SELLER-1',
  );

  assert.equal(stored()?.userId, 'user-1', 'must use the signed-in account, not the body');
  assert.equal((stored() as unknown as Record<string, unknown>).status, undefined);
});

test('drops an identity number smuggled into a free-form section', async () => {
  const { service, stored } = buildService();

  await service.submit(
    {
      ...FULL_APPLICATION,
      business: { businessName: 'X', ownerPanNumber: 'ABCDE1234F', aadhaarCopy: '123456784921' },
    },
    'user-1',
    'BNB-SELLER-1',
  );

  assert.equal(JSON.stringify(stored()?.wizardData).includes('ABCDE1234F'), false);
  assert.equal(JSON.stringify(stored()?.wizardData).includes('123456784921'), false);
});

test('refuses an application that sells nothing', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.submit({ selling: { selectedTypes: [] } }, 'user-1', 'BNB-SELLER-1'),
    /at least one/i,
  );
});

test('ignores a seller type it does not offer', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.submit({ selling: { selectedTypes: ['weapons'] } }, 'user-1', 'BNB-SELLER-1'),
    /at least one/i,
  );
});

test('refuses a GSTIN that is not 15 characters', async () => {
  const { service } = buildService();

  await assert.rejects(
    () =>
      service.submit(
        { ...FULL_APPLICATION, business: { gstin: '29AAAAA' } },
        'user-1',
        'BNB-SELLER-1',
      ),
    /15 characters/,
  );
});

test('refuses a malformed IFSC rather than storing it', async () => {
  const { service } = buildService();

  await assert.rejects(
    () =>
      service.submit(
        { ...FULL_APPLICATION, bank: { ifscCode: 'NOTANIFSC' } },
        'user-1',
        'BNB-SELLER-1',
      ),
    /valid IFSC/,
  );
});

test('stores the PAN sealed, with only its last four in the clear', async () => {
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(stored()?.panNumber, null);
  assert.equal(stored()?.panLast4, '234F');
  assert.equal(JSON.stringify(stored()).includes('ABCDE1234F'), false);
  assert.equal(openPan(stored()!.panEnc!, 'seller_application:user-1'), 'ABCDE1234F');
});

test('drops a masked PAN instead of storing the mask', async () => {
  // "XXXXX1234X" is what the browser shows once a PAN has been entered. There
  // is nothing in it worth keeping.
  const { service, stored } = buildService();

  await service.submit(
    { ...FULL_APPLICATION, identity: { panNumber: 'XXXXX1234X' } },
    'user-1',
    'BNB-SELLER-1',
  );

  assert.equal(stored()?.panNumber, null);
  assert.equal(stored()?.panEnc ?? null, null);
});

test('approving records the decision against the reviewing admin', async () => {
  const { service, reviewed } = buildService();

  const result = await service.review({
    id: 'app-1',
    decision: 'approved',
    feedback: '',
    adminUserId: 'admin-1',
  });

  assert.equal(result.status, 'approved');
  assert.equal(reviewed()?.reviewedBy, 'admin-1');
  assert.equal(reviewed()?.reviewerFeedback, null, 'an approval needs no explanation');
});

test('rejecting without a reason is refused', async () => {
  // A status with no reason leaves the applicant unable to act on it.
  const { service, reviewed } = buildService();

  await assert.rejects(
    () => service.review({ id: 'app-1', decision: 'rejected', feedback: '  ', adminUserId: 'admin-1' }),
    /say what is wrong/i,
  );
  assert.equal(reviewed(), undefined, 'nothing may be written when it is refused');
});

test('asking for more information also needs a reason', async () => {
  const { service } = buildService();

  await assert.rejects(
    () =>
      service.review({
        id: 'app-1',
        decision: 'more_info_required',
        feedback: '',
        adminUserId: 'admin-1',
      }),
    /say what is wrong/i,
  );
});

test('refuses a decision it does not recognise', async () => {
  // 'suspended' and 'deleted' are not review outcomes, and neither is anything
  // else a caller invents.
  const { service } = buildService();

  await assert.rejects(
    () =>
      service.review({ id: 'app-1', decision: 'suspended', feedback: 'x', adminUserId: 'admin-1' }),
    /approve, reject/i,
  );
});

test('will not decide an application nobody has submitted', async () => {
  const { service } = buildService({ status: 'draft' });

  await assert.rejects(
    () => service.review({ id: 'app-1', decision: 'approved', feedback: '', adminUserId: 'admin-1' }),
    /not been submitted/i,
  );
});

test('an unknown application is a 404, not a silent no-op', async () => {
  const { service } = buildService(null);

  await assert.rejects(
    () => service.review({ id: 'nope', decision: 'approved', feedback: '', adminUserId: 'admin-1' }),
    /no such application/i,
  );
});

test('being signed in is not being a seller', async () => {
  // Approval grants the seller row, and that row is the only door to pricing
  // goods or naming delivery areas.
  const { service } = buildService({ status: 'submitted' }, null);

  await assert.rejects(() => service.workspace('user-1'), /has not been approved/);
  await assert.rejects(() => service.saveOffer('user-1', { skuId: 'sku-cement' }), /has not been approved/);
});

test('a suspended seller cannot change his prices', async () => {
  const { service } = buildService({ status: 'approved' }, {
    id: 'seller-1', businessName: 'Dharwad Traders', status: 'suspended',
    commissionBp: 250, deliveryFeePaise: null, freeAbovePaise: null,
  });

  await assert.rejects(
    () => service.saveOffer('user-1', { skuId: 'sku-cement', pricePaise: 36_500 }),
    /suspended/,
  );
});

/** Runs with ordering on or off, and puts the setting back afterwards. */
function setOrdering(t: TestContext, value: 'true' | 'false') {
  const saved = process.env.MATERIALS_ORDERING;
  t.after(() => {
    if (saved === undefined) delete process.env.MATERIALS_ORDERING;
    else process.env.MATERIALS_ORDERING = saved;
  });
  process.env.MATERIALS_ORDERING = value;
}

test('while buyers only enquire, a shop needs no commission rate to be live', async (t) => {
  setOrdering(t, 'false');
  const { service } = buildService({ status: 'approved' }, {
    id: 'seller-1', businessName: 'Dharwad Traders', status: 'active',
    commissionBp: null, deliveryFeePaise: null, freeAbovePaise: null,
  });

  assert.equal((await service.workspace('user-1')).canSell, false, 'not before it says where it delivers');
  await service.replacePincodes('user-1', { pincodes: ['580020'] });
  assert.equal((await service.workspace('user-1')).canSell, true);
});

test('a seller with no commission rate is told he cannot sell yet', async (t) => {
  setOrdering(t, 'true');
  // Rather than leaving him to work it out from an empty shop: he can list
  // goods that nobody can buy, which looks like a broken site.
  const { service } = buildService({ status: 'approved' }, {
    id: 'seller-1', businessName: 'Dharwad Traders', status: 'active',
    commissionBp: null, deliveryFeePaise: null, freeAbovePaise: null,
  });
  await service.replacePincodes('user-1', { pincodes: ['580020'] });

  const workspace = await service.workspace('user-1');
  assert.equal(workspace.canSell, false);
});

test('a seller with a rate but nowhere to deliver cannot sell either', async () => {
  const { service } = buildService();

  // No pincodes registered, so nobody's buyer can see him.
  assert.equal((await service.workspace('user-1')).canSell, false);

  await service.replacePincodes('user-1', { pincodes: ['580020', '580029'] });
  assert.equal((await service.workspace('user-1')).canSell, true);
});

test('the same pincode sent twice is a slip, not an error', async () => {
  const { service } = buildService();

  const saved = await service.replacePincodes('user-1', { pincodes: ['580020', '580020'] });
  assert.deepEqual(saved, ['580020']);
});

test('a pincode that is not a pincode is refused', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.replacePincodes('user-1', { pincodes: ['012345'] }),
    /is not a pincode/,
  );
});

test('a seller prices a product, he does not invent one', async () => {
  // Letting sellers create products is how the same bag of cement ends up in
  // the catalogue forty times with forty spellings.
  const { service } = buildService();

  await assert.rejects(
    () => service.saveOffer('user-1', { skuId: 'sku-invented', pricePaise: 100 }),
    /No such product/,
  );
});

test('an MRP below the price is refused', async () => {
  // It would render as a struck-through number smaller than what is charged —
  // a discount claim that reads as a markup.
  const { service } = buildService();

  await assert.rejects(
    () => service.saveOffer('user-1', { skuId: 'sku-cement', pricePaise: 36_500, mrpPaise: 30_000 }),
    /cannot be lower than the price/,
  );
});

test("a seller's offer is stored against his own seller id, not one he sends", async () => {
  const { service, savedOffer } = buildService();

  await service.saveOffer('user-1', {
    skuId: 'sku-cement',
    pricePaise: 36_500,
    sellerId: 'somebody-else',
  });

  assert.equal(savedOffer()?.sellerId, 'seller-1');
});

test('a commission over 100% is refused', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.setCommission('seller-1', { commissionBp: 10_001 }),
    /between 0 and 10000/,
  );
  await assert.rejects(
    () => service.setCommission('seller-1', { commissionBp: 2.5 }),
    /between 0 and 10000/,
  );
});

test('free is a commission rate', async () => {
  const { service } = buildService();

  assert.equal((await service.setCommission('seller-1', { commissionBp: 0 })).commissionBp, 0);
});

test('free delivery is nought, not nothing', async () => {
  // Nothing means "use the platform's ₹250". A seller who promises free
  // delivery and is read as having said nothing bills his customers ₹250.
  const { service, savedDelivery } = buildService();

  await service.setDeliveryTerms('user-1', { deliveryFeePaise: 0 });

  assert.equal(savedDelivery()?.deliveryFeePaise, 0);
});

test("saying nothing keeps the platform's rates", async () => {
  const { service, savedDelivery } = buildService();

  await service.setDeliveryTerms('user-1', {});

  assert.equal(savedDelivery()?.deliveryFeePaise, null);
  assert.equal(savedDelivery()?.freeAbovePaise, null);
});

test('a threshold with no charge behind it is refused', async () => {
  // Delivery would fall back to the platform's rates and the number he typed
  // would quietly do nothing at all.
  const { service, savedDelivery } = buildService();

  await assert.rejects(
    () => service.setDeliveryTerms('user-1', { freeAbovePaise: 300_000 }),
    /Set your own delivery charge first/,
  );
  assert.equal(savedDelivery(), undefined);
});

test('free delivery above nothing is refused as the contradiction it is', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.setDeliveryTerms('user-1', { deliveryFeePaise: 15_000, freeAbovePaise: 0 }),
    /set the charge to zero instead/,
  );
});

test('a delivery charge in rupees rather than paise is refused', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.setDeliveryTerms('user-1', { deliveryFeePaise: 150.5 }),
    /whole number of paise/,
  );
});

test('a suspended seller cannot change what he charges to deliver', async () => {
  const { service } = buildService({ status: 'approved' }, {
    id: 'seller-1', businessName: 'Dharwad Traders', status: 'suspended',
    commissionBp: 250, deliveryFeePaise: null, freeAbovePaise: null,
  });

  await assert.rejects(
    () => service.setDeliveryTerms('user-1', { deliveryFeePaise: 0 }),
    /suspended/,
  );
});

test('asks for orders by the signed-in seller, whatever the query says', async () => {
  const asked: { sellerId: string; query: Record<string, unknown> }[] = [];
  const repository = {
    async findSellerForUser() {
      return { id: 'seller-1', status: 'active', commissionBp: 250 };
    },
  };
  const service = new SellerService(repository as never, {} as never, undefined, {
    async listForSeller(sellerId: string, query: Record<string, unknown>) {
      asked.push({ sellerId, query });
      return {
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        counts: { placed: 0, confirmed: 0, dispatched: 0, delivered: 0, cancelled: 0 },
      };
    },
  });

  await service.orders('user-1', { sellerId: 'seller-2', status: 'confirmed' });

  assert.equal(asked[0]?.sellerId, 'seller-1');
});

test('a suspended seller sees no orders', async () => {
  const repository = {
    async findSellerForUser() {
      return { id: 'seller-1', status: 'suspended', commissionBp: 250 };
    },
  };
  let asked = false;
  const service = new SellerService(repository as never, {} as never, undefined, {
    async listForSeller() {
      asked = true;
      return {
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        counts: { placed: 0, confirmed: 0, dispatched: 0, delivered: 0, cancelled: 0 },
      };
    },
  });

  await assert.rejects(service.orders('user-1', {}), { code: 'SELLER_SUSPENDED' });
  assert.equal(asked, false);
});

test('a suspended seller sees no statement (decision C9)', async () => {
  const repository = {
    async findSellerForUser() {
      return { id: 'seller-1', status: 'suspended', commissionBp: 250 };
    },
  };
  let asked = false;
  const service = new SellerService(repository as never, {} as never, undefined, undefined, {
    async statement() {
      asked = true;
      return {} as never;
    },
  });

  await assert.rejects(service.statement('user-1', {}), { code: 'SELLER_SUSPENDED' });
  assert.equal(asked, false);
});

test("an active seller's statement is asked for by their own seller id, not the request's", async () => {
  const repository = {
    async findSellerForUser() {
      return { id: 'seller-1', status: 'active', commissionBp: 250 };
    },
  };
  const asked: unknown[] = [];
  const service = new SellerService(repository as never, {} as never, undefined, undefined, {
    async statement(sellerId: string, query: Record<string, unknown>) {
      asked.push({ sellerId, query });
      return {} as never;
    },
  });

  await service.statement('user-1', { sellerId: 'someone-else', page: '2' });

  assert.deepEqual(asked, [{ sellerId: 'seller-1', query: { sellerId: 'someone-else', page: '2' } }]);
});

function enquiryBook(asked: { sellerId: string; args: unknown[] }[]) {
  return {
    async listForSeller(sellerId: string, query: Record<string, unknown>) {
      asked.push({ sellerId, args: [query] });
      return { items: [], total: 0, page: 1, limit: 20, newCount: 0 };
    },
    async newBySeller() {
      return new Map();
    },
    async setStatus(sellerId: string, enquiryId: string, body: unknown) {
      asked.push({ sellerId, args: [enquiryId, body] });
      return {
        id: enquiryId, createdAt: '2026-12-14T10:00:00.000Z', status: 'called' as const, skuCode: null,
        productName: null, unit: null, quantity: null, pincode: '580020', message: null,
        buyerName: null, buyerPhone: '+919800000000',
      };
    },
  };
}

test('enquiries are read and marked as the signed-in seller, whatever the request says', async () => {
  const asked: { sellerId: string; args: unknown[] }[] = [];
  const repository = {
    async findSellerForUser() {
      return { id: 'seller-1', status: 'active', commissionBp: 250 };
    },
  };
  const service = new SellerService(repository as never, {} as never, undefined, undefined, undefined, enquiryBook(asked));

  await service.enquiries('user-1', { sellerId: 'seller-2' });
  await service.setEnquiryStatus('user-1', 'enquiry-1', { status: 'called', sellerId: 'seller-2' });

  assert.deepEqual(asked.map((call) => call.sellerId), ['seller-1', 'seller-1']);
});

test('a suspended seller sees no enquiries', async () => {
  const asked: { sellerId: string; args: unknown[] }[] = [];
  const repository = {
    async findSellerForUser() {
      return { id: 'seller-1', status: 'suspended', commissionBp: 250 };
    },
  };
  const service = new SellerService(repository as never, {} as never, undefined, undefined, undefined, enquiryBook(asked));

  await assert.rejects(service.enquiries('user-1', {}), { code: 'SELLER_SUSPENDED' });
  await assert.rejects(service.setEnquiryStatus('user-1', 'enquiry-1', { status: 'called' }), {
    code: 'SELLER_SUSPENDED',
  });
  assert.deepEqual(asked, []);
});

test('a verifier cannot decide their own seller application', async () => {
  const { service, reviewed } = buildService();
  const own = { id: 'app-1', decision: 'approved', feedback: '', adminUserId: 'user-1' };

  await assert.rejects(service.review({ ...own, reviewerStaffRoles: ['verifier'] }), {
    code: 'CANNOT_REVIEW_OWN',
  });
  assert.equal(reviewed(), undefined);

  await service.review({ ...own, adminUserId: 'someone-else', reviewerStaffRoles: ['verifier'] });
  assert.equal(reviewed()?.status, 'approved');
});


test('a materials application must say where the seller delivers and what they sell', async () => {
  const { service } = buildService();
  const { listing: _listing, ...withoutListing } = FULL_APPLICATION;

  await assert.rejects(() => service.submit(withoutListing, 'user-1', 'BNB-SELLER-1'), {
    code: 'LISTING_REQUIRED',
  });
  await assert.rejects(
    () =>
      service.submit(
        { ...FULL_APPLICATION, listing: { pincodes: [], offers: FULL_APPLICATION.listing.offers } },
        'user-1',
        'BNB-SELLER-1',
      ),
    { code: 'NO_PINCODES' },
  );
  await assert.rejects(
    () =>
      service.submit(
        { ...FULL_APPLICATION, listing: { pincodes: ['580020'], offers: [] } },
        'user-1',
        'BNB-SELLER-1',
      ),
    { code: 'NO_PRODUCTS' },
  );
});

test('only catalogue products can be listed, each with a price above nil', async () => {
  const { service } = buildService();
  const send = (offers: unknown[]) =>
    service.submit(
      { ...FULL_APPLICATION, listing: { pincodes: ['580020'], offers } },
      'user-1',
      'BNB-SELLER-1',
    );

  await assert.rejects(() => send([{ skuId: '22222222-2222-4222-8222-222222222222', pricePaise: 100 }]), {
    code: 'SKU_NOT_FOUND',
  });
  await assert.rejects(() => send([{ skuId: 'my own product', pricePaise: 100 }]), { code: 'SKU_NOT_FOUND' });
  await assert.rejects(() => send([{ skuId: CEMENT_ID, pricePaise: 0 }]), { code: 'INVALID_PRICE' });
  await assert.rejects(() => send([{ skuId: CEMENT_ID, pricePaise: 365.5 }]), { code: 'INVALID_PRICE' });
});

test('keeps the listing as checked: pincodes folded, a product priced twice keeps the last price', async () => {
  const { service, stored } = buildService();

  await service.submit(
    {
      ...FULL_APPLICATION,
      listing: {
        pincodes: ['580020', ' 580020', '580021'],
        offers: [
          { skuId: CEMENT_ID, pricePaise: 36000, note: 'ignored' },
          { skuId: CEMENT_ID, pricePaise: 36500 },
        ],
        extra: 'dropped',
      },
    },
    'user-1',
    'BNB-SELLER-1',
  );

  assert.deepEqual((stored()?.wizardData as Record<string, unknown>).listing, {
    pincodes: ['580020', '580021'],
    offers: [{ skuId: CEMENT_ID, pricePaise: 36500, stockQty: null, dispatchDays: null }],
  });
});

test('a properties or services application needs no listing', async () => {
  const { service, stored } = buildService();
  const { listing: _listing, ...rest } = FULL_APPLICATION;

  await service.submit({ ...rest, selling: { selectedTypes: ['services'] } }, 'user-1', 'BNB-SELLER-1');

  assert.equal((stored()?.wizardData as Record<string, unknown>).listing, undefined);
});

test('an applicant browses the catalogue with nothing of anybody else’s on it', async () => {
  let askedFor: unknown = 'not asked';
  const service = new SellerService(
    {
      async listProducts(sellerId: string | null) {
        askedFor = sellerId;
        return { items: [], total: 0, myOfferCount: 7 };
      },
    } as never,
    {} as never,
  );

  const page = await service.catalogueForApplicant({ mine: 'true', page: '2' });

  assert.equal(askedFor, null);
  assert.equal(page.myOfferCount, 0);
  assert.equal(page.page, 2);
});

test('the review queue shows the listing by product name, and none for older applications', async () => {
  const row = {
    id: 'app-1',
    referenceNumber: 'BNB-SELLER-1',
    status: 'submitted',
    sellerTypes: ['materials'],
    businessName: 'Sterling Materials LLP',
    businessType: null,
    gstin: null,
    primaryCity: null,
    aadhaarLast4: null,
    bankAccountLast4: null,
    applicantName: 'Robert',
    applicantPhone: '+919800000001',
    submittedAt: new Date('2026-12-15T09:00:00Z'),
  };
  const service = new SellerService(
    {
      async listForReview() {
        return [
          { ...row, wizardData: { listing: { pincodes: ['580020'], offers: [{ skuId: CEMENT_ID, pricePaise: 36500 }] } } },
          { ...row, id: 'app-2', wizardData: {} },
        ];
      },
      async findProducts(ids: string[]) {
        return ids.map((id) => ({ id, name: 'OPC 53 Cement', unit: 'bag' }));
      },
    } as never,
    {} as never,
  );

  const [withListing, older] = await service.listForReview();

  assert.deepEqual(withListing?.listing, {
    pincodes: ['580020'],
    products: [{ skuId: CEMENT_ID, name: 'OPC 53 Cement', unit: 'bag', pricePaise: 36500 }],
  });
  assert.equal(older?.listing, null);
});

test('a seller sets a dispatch time from the same day up to 60 days, or leaves it unsaid', async () => {
  const sameDay = buildService();
  await sameDay.service.saveOffer('user-1', { skuId: 'sku-cement', pricePaise: 36_500, dispatchDays: 0 });
  assert.equal(sameDay.savedOffer()?.dispatchDays, 0);

  const unsaid = buildService();
  await unsaid.service.saveOffer('user-1', { skuId: 'sku-cement', pricePaise: 36_500 });
  assert.equal(unsaid.savedOffer()?.dispatchDays, null);

  for (const bad of [61, -1, 2.5, '3']) {
    const { service } = buildService();
    await assert.rejects(
      () => service.saveOffer('user-1', { skuId: 'sku-cement', pricePaise: 36_500, dispatchDays: bad }),
      { code: 'INVALID_DISPATCH_DAYS' },
    );
  }
});

test('an applicant can give stock and dispatch time with each price, checked like the dashboard', async () => {
  const { service, stored } = buildService();

  await service.submit(
    {
      ...FULL_APPLICATION,
      listing: {
        pincodes: ['580020'],
        offers: [{ skuId: CEMENT_ID, pricePaise: 36500, stockQty: 400, dispatchDays: 2 }],
      },
    },
    'user-1',
    'BNB-SELLER-1',
  );
  assert.deepEqual((stored()?.wizardData as { listing: { offers: unknown } }).listing.offers, [
    { skuId: CEMENT_ID, pricePaise: 36500, stockQty: 400, dispatchDays: 2 },
  ]);

  const again = buildService();
  await assert.rejects(
    () =>
      again.service.submit(
        {
          ...FULL_APPLICATION,
          listing: { pincodes: ['580020'], offers: [{ skuId: CEMENT_ID, pricePaise: 36500, dispatchDays: 90 }] },
        },
        'user-1',
        'BNB-SELLER-1',
      ),
    { code: 'INVALID_DISPATCH_DAYS' },
  );
});
