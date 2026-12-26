import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NearbySeller } from '@buybuild/contracts/types';
import { nearbySellerCards, nearbySellersState } from './nearbySellers.ts';

const shop: NearbySeller = {
  id: 's1',
  businessName: 'Sample Traders',
  productCount: 4,
  categories: [
    { slug: 'steel', name: 'Steel' },
    { slug: 'cement', name: 'Cement' },
    { slug: 'glass', name: 'Glass' },
  ],
  products: [
    {
      skuCode: 'mat-101',
      name: 'UltraTech Super',
      brandName: 'UltraTech',
      category: 'cement',
      categoryName: 'Cement',
      unit: 'bag',
      imageUrl: null,
      inStock: true,
      priceRange: { lowPaise: 42500, highPaise: 47000 },
    },
  ],
};

test('a seller card keeps the server’s most-sold-first categories and its products with prices', () => {
  assert.deepEqual(nearbySellerCards([shop]), [
    {
      id: 's1',
      name: 'Sample Traders',
      productCount: 4,
      countLabel: '4 products',
      categories: [
        { slug: 'steel', name: 'Steel and metal' },
        { slug: 'cement', name: 'Cement' },
        { slug: 'glass', name: 'Glass' },
      ],
      products: [
        { skuCode: 'mat-101', name: 'UltraTech Super', category: 'cement', imageUrl: null, price: '₹425 to ₹470', caption: 'per bag, incl. GST' },
      ],
    },
  ]);
  assert.equal(nearbySellerCards([{ ...shop, productCount: 1 }])[0]?.countLabel, '1 product');
});

test('sellers near you: no pincode, loading, could not load, none, or the cards', () => {
  const failed = new Error('Could not load the sellers near you.');
  assert.equal(nearbySellersState(null, { data: undefined, error: null }).kind, 'no-pincode');
  assert.equal(nearbySellersState('580020', { data: undefined, error: null }).kind, 'loading');
  assert.deepEqual(nearbySellersState('580020', { data: undefined, error: failed }), { kind: 'error', error: failed });
  assert.equal(nearbySellersState('580020', { data: { items: [] }, error: null }).kind, 'empty');
  assert.equal(nearbySellersState('580020', { data: { items: [shop] }, error: failed }).kind, 'ready');
});

test('a cement bag’s photo, which carries its maker’s brand, is never passed on', () => {
  const [product] = shop.products;
  assert.ok(product);
  const cards = nearbySellerCards([
    {
      ...shop,
      products: [
        { ...product, imageUrl: '/images/cement.webp' },
        { ...product, skuCode: 'mat-201', category: 'steel', imageUrl: '/images/steel.webp' },
      ],
    },
  ]);
  assert.deepEqual(cards[0]?.products.map(({ imageUrl }) => imageUrl), [null, '/images/steel.webp']);
});

test('without a pincode there are no cards, and so no price words, even over sellers already loaded', () => {
  assert.deepEqual(nearbySellersState(null, { data: { items: [shop] }, error: null }), { kind: 'no-pincode' });
});
