import assert from 'node:assert/strict';
import test from 'node:test';

import { CatalogueService } from './catalogue.service.js';

function buildService(
  existingCategories = ['cement', 'steel'],
  skuCodeOwner: string | null = null,
  // Last on purpose: inserting it above shifts every positional call site, and
  // the ones passing `skuCodeOwner` started failing on a brand instead.
  existingBrands = ['ultratech', 'jindal'],
) {
  let savedProduct: Record<string, unknown> | undefined;
  let savedCategory: Record<string, unknown> | undefined;

  const repository = {
    async listActiveCategories() {
      return [];
    },
    async listAllCategories() {
      return [];
    },
    async saveCategory(input: Record<string, unknown>) {
      savedCategory = input;
      return input;
    },
    async findCategory(slug: string) {
      return existingCategories.includes(slug) ? { slug, isActive: true } : null;
    },
    // Brands are a curated list now, and a product references one. Free text is
    // what split JSW across six pages.
    async findBrand(slug: string) {
      return existingBrands.includes(slug) ? { slug, name: slug, isActive: true } : null;
    },
    async listAllProducts() {
      return [];
    },
    async findBySkuCode(_code: string, excludingId: string | null) {
      // The real query excludes the product being edited, so the fake must too
      // — otherwise saving a product without touching its code refuses itself.
      if (skuCodeOwner === null || skuCodeOwner === excludingId) return null;
      return { id: skuCodeOwner };
    },
    // The originals were inserted by hand with site-relative photos.
    async findProductImageUrl(id: string) {
      return id === 'product-1' ? { imageUrl: '/ultratech.jpg' } : null;
    },
    async saveProduct(input: Record<string, unknown>) {
      savedProduct = input;
      return { ...input, categoryName: 'Cement & binders', offerCount: 0 };
    },
  };

  return {
    service: new CatalogueService(repository as never),
    savedProduct: () => savedProduct,
    savedCategory: () => savedCategory,
  };
}

const PRODUCT = {
  skuCode: 'mat-201',
  name: 'UltraTech 53 Grade Cement',
  category: 'cement',
  // The brand's slug, not its name — the name lives on the brand.
  brand: 'ultratech',
  unit: 'bag',
  gstRateBp: 2800,
};

test('a product must belong to a category that exists', async () => {
  // Otherwise the foreign key refuses it and the admin sees a database error
  // rather than a sentence telling him what he typed wrong.
  const { service, savedProduct } = buildService();

  await assert.rejects(
    () => service.saveProduct({ ...PRODUCT, category: 'tiles' }),
    /no category "tiles"/,
  );
  assert.equal(savedProduct(), undefined);
});

test('two products cannot answer to one code', async () => {
  // The code is how a person finds a product. Two of them makes every later
  // conversation about "mat-101" ambiguous.
  const { service } = buildService(['cement'], 'some-other-product');

  await assert.rejects(() => service.saveProduct(PRODUCT), /already uses mat-201/);
});

test('editing a product keeps its own code', async () => {
  // The clash check has to exclude the product being edited, or saving a
  // product without touching its code would refuse itself.
  const { service, savedProduct } = buildService(['cement'], 'product-1');

  await service.saveProduct({ ...PRODUCT, id: 'product-1' });

  assert.equal(savedProduct()?.skuCode, 'mat-201');
});

test('a site-relative image is refused, because it is broken everywhere but the website', async () => {
  // The seeded twelve store paths like /ultratech.jpg, which resolve on the
  // website and are simply missing in the app. A new product may not add another.
  const { service } = buildService();

  await assert.rejects(
    () => service.saveProduct({ ...PRODUCT, imageUrl: '/ultratech.jpg' }),
    /has to start with https/,
  );
});

test('an edit that sends back the stored site-relative photo keeps it', async () => {
  // The console round-trips the stored path, so renaming one of the
  // hand-inserted originals used to be refused unless its photo was deleted.
  const { service, savedProduct } = buildService(['cement'], 'product-1');

  await service.saveProduct({
    ...PRODUCT,
    id: 'product-1',
    name: 'UltraTech Cement renamed',
    imageUrl: '/ultratech.jpg',
  });

  assert.equal(savedProduct()?.imageUrl, '/ultratech.jpg');
  assert.equal(savedProduct()?.name, 'UltraTech Cement renamed');
});

test('an edit cannot swap in a different site-relative path', async () => {
  const { service, savedProduct } = buildService(['cement'], 'product-1');

  await assert.rejects(
    () => service.saveProduct({ ...PRODUCT, id: 'product-1', imageUrl: '/other.jpg' }),
    /has to start with https/,
  );
  assert.equal(savedProduct(), undefined);
});

test("a product cannot borrow another product's site-relative path", async () => {
  const { service, savedProduct } = buildService(['cement'], 'product-9');

  await assert.rejects(
    () => service.saveProduct({ ...PRODUCT, id: 'product-9', imageUrl: '/ultratech.jpg' }),
    /has to start with https/,
  );
  assert.equal(savedProduct(), undefined);
});

test('no image at all is fine', async () => {
  const { service, savedProduct } = buildService();

  await service.saveProduct({ ...PRODUCT, imageUrl: '' });

  assert.equal(savedProduct()?.imageUrl, null);
});

test('GST is whole basis points, and nothing else', async () => {
  // It decides what every customer is charged, and 28 would silently become
  // 0.28% rather than 28%.
  const { service } = buildService();

  // 28 is deliberately absent: 28 basis points is 0.28%, a legitimate rate, so
  // the API cannot tell it from an admin who meant 28%. That confusion is the
  // screen's to prevent — it takes a percentage and converts, exactly as the
  // commission field does.
  for (const bad of [2800.5, -1, 10_001, '2800']) {
    await assert.rejects(
      () => service.saveProduct({ ...PRODUCT, gstRateBp: bad }),
      /whole basis points/,
      String(bad),
    );
  }
});

test('zero GST is a rate, not a missing one', async () => {
  const { service, savedProduct } = buildService();

  await service.saveProduct({ ...PRODUCT, gstRateBp: 0 });

  assert.equal(savedProduct()?.gstRateBp, 0);
});

test('a product is retired, never deleted', async () => {
  // Orders reference it, and an invoice from March has to go on naming what
  // was actually bought.
  const { service, savedProduct } = buildService();

  await service.saveProduct({ ...PRODUCT, isActive: false });

  assert.equal(savedProduct()?.isActive, false);
});

test('a new product is active unless it says otherwise', async () => {
  const { service, savedProduct } = buildService();

  await service.saveProduct(PRODUCT);

  assert.equal(savedProduct()?.isActive, true);
});

test('clearing a photo leaves the badge, delivery time and QR mark alone', async () => {
  // The console has no inputs for these three, so its edit never sends them.
  // `undefined` is what Drizzle skips: the column keeps what is stored.
  const { service, savedProduct } = buildService(['cement'], 'product-1');

  await service.saveProduct({ ...PRODUCT, id: 'product-1', imageUrl: null });

  assert.equal(savedProduct()?.imageUrl, null);
  assert.equal(savedProduct()?.badge, undefined);
  assert.equal(savedProduct()?.deliveryTime, undefined);
  assert.equal(savedProduct()?.isQrVerified, undefined);
});

test('an edit that leaves out isActive does not bring a retired product back', async () => {
  const { service, savedProduct } = buildService(['cement'], 'product-1');

  await service.saveProduct({ ...PRODUCT, id: 'product-1' });

  assert.equal(savedProduct()?.isActive, undefined);
  assert.equal(savedProduct()?.specification, undefined);
  assert.equal(savedProduct()?.imageUrl, undefined);
});

test('an edit can still clear a badge or delivery time on purpose', async () => {
  const { service, savedProduct } = buildService(['cement'], 'product-1');

  await service.saveProduct({
    ...PRODUCT,
    id: 'product-1',
    badge: '',
    deliveryTime: null,
    isQrVerified: false,
  });

  assert.equal(savedProduct()?.badge, null);
  assert.equal(savedProduct()?.deliveryTime, null);
  assert.equal(savedProduct()?.isQrVerified, false);
});

test('a new product starts with no badge, no delivery time and no QR mark', async () => {
  const { service, savedProduct } = buildService();

  await service.saveProduct(PRODUCT);

  assert.equal(savedProduct()?.badge, null);
  assert.equal(savedProduct()?.deliveryTime, null);
  assert.equal(savedProduct()?.isQrVerified, false);
  assert.equal(savedProduct()?.specification, '');
  assert.equal(savedProduct()?.imageUrl, null);
});

test('a category key is fixed, lowercase and simple', async () => {
  const { service } = buildService();

  for (const bad of ['Tiles & Flooring', 'a', 'tiles flooring', '']) {
    await assert.rejects(
      () => service.saveCategory({ slug: bad, name: 'Tiles' }),
      /category key/,
      JSON.stringify(bad),
    );
  }
});

test('a category needs a name a person can read', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.saveCategory({ slug: 'tiles', name: 'x' }), /a name/);
});

test('a category is retired with a flag, and can be brought back', async () => {
  const { service, savedCategory } = buildService();

  await service.saveCategory({ slug: 'tiles', name: 'Tiles & flooring', isActive: false });
  assert.equal(savedCategory()?.isActive, false);

  await service.saveCategory({ slug: 'tiles', name: 'Tiles & flooring' });
  assert.equal(savedCategory()?.isActive, true);
});

test('a product saves its specifications, description and HSN code, checked', async () => {
  const { service, savedProduct } = buildService();

  await service.saveProduct({
    ...PRODUCT,
    specs: [{ label: 'Grade', value: 'OPC 53' }, { label: '', value: '' }],
    description: ' For slabs and columns. ',
    hsnCode: '2523 29',
  });

  assert.deepEqual(savedProduct()?.specs, [{ label: 'Grade', value: 'OPC 53' }]);
  assert.equal(savedProduct()?.description, 'For slabs and columns.');
  assert.equal(savedProduct()?.hsnCode, '252329');
});

test('an edit that leaves the details out keeps them; one that sends them replaces or clears them', async () => {
  const kept = buildService(['cement'], 'product-1');
  await kept.service.saveProduct({ ...PRODUCT, id: 'product-1' });
  assert.equal(kept.savedProduct()?.specs, undefined);
  assert.equal(kept.savedProduct()?.description, undefined);
  assert.equal(kept.savedProduct()?.hsnCode, undefined);

  const cleared = buildService(['cement'], 'product-1');
  await cleared.service.saveProduct({ ...PRODUCT, id: 'product-1', specs: [], description: '', hsnCode: null });
  assert.deepEqual(cleared.savedProduct()?.specs, []);
  assert.equal(cleared.savedProduct()?.description, '');
  assert.equal(cleared.savedProduct()?.hsnCode, null);
});

test('a bad detail is refused before anything is saved', async () => {
  const { service, savedProduct } = buildService();

  await assert.rejects(() => service.saveProduct({ ...PRODUCT, hsnCode: '25' }), { code: 'INVALID_HSN_CODE' });
  await assert.rejects(() => service.saveProduct({ ...PRODUCT, specs: [{ label: 'Grade' }] }), {
    code: 'INCOMPLETE_SPEC',
  });
  assert.equal(savedProduct(), undefined);
});
