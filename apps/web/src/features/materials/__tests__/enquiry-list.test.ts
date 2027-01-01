import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addToEnquiryList,
  readEnquiryList,
  reconcilePick,
  restoreEnquiryList,
  shopsFor,
  writeEnquiryList,
  type EnquiryRow,
} from '../enquiry-list';
import { ENQUIRY_LIST } from '../../../shared/lib/browser-lists';
import {
  clearSession,
  forgetRefusedUser,
  setSession,
  signOut,
} from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';

const row = (
  skuCode: string,
  sellerId: string | null,
  sellerName: string | null,
  inStock = true,
): EnquiryRow => ({
  skuCode,
  sellerId,
  sellerName,
  inStock,
});
const codes = () => readEnquiryList().map((item) => item.skuCode);

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('the stored list', () => {
  it('adds once, with no quantity, and remembers the shop it was added from', () => {
    expect(addToEnquiryList('CEM-1')).toBe('added');
    expect(addToEnquiryList('CEM-1', 'shop-1')).toBe('added');
    addToEnquiryList('TMT-1', 'shop-2');
    expect(readEnquiryList()).toEqual([
      { skuCode: 'CEM-1', quantity: null },
      { skuCode: 'TMT-1', quantity: null, sellerId: 'shop-2' },
    ]);
  });

  it('holds 20 products and no more', () => {
    for (let n = 0; n < 20; n += 1) expect(addToEnquiryList(`SKU-${n}`)).toBe('added');
    expect(addToEnquiryList('SKU-20')).toBe('full');
    expect(codes()).toHaveLength(20);
  });

  it('drops what is damaged and trims a longer list on read', () => {
    localStorage.setItem(
      ENQUIRY_LIST.key,
      JSON.stringify([
        null,
        'CEM-1',
        { skuCode: 'bad code', quantity: 1 },
        { skuCode: 'A', quantity: 0 },
        { skuCode: 'B', quantity: 1.5 },
        { skuCode: 'C', quantity: 1_000_001 },
        { skuCode: 'D', quantity: 3, sellerId: 7 },
        { skuCode: 'D', quantity: 4 },
        ...Array.from({ length: 30 }, (_, n) => ({ skuCode: `SKU-${n}`, quantity: null })),
      ]),
    );
    expect(codes()).toHaveLength(20);
    expect(readEnquiryList()[0]).toEqual({ skuCode: 'D', quantity: 3 });
    localStorage.setItem(ENQUIRY_LIST.key, '{not json');
    expect(readEnquiryList()).toEqual([]);
  });

  it('says so when the browser will not keep it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(addToEnquiryList('CEM-1')).toBe('blocked');
  });

  it('undoes a removal in place, keeping what changed since', () => {
    const before = [
      { skuCode: 'A', quantity: 1 },
      { skuCode: 'B', quantity: 2 },
    ];
    writeEnquiryList([{ skuCode: 'B', quantity: 9 }]);
    restoreEnquiryList(before);
    expect(readEnquiryList()).toEqual([
      { skuCode: 'A', quantity: 1 },
      { skuCode: 'B', quantity: 9 },
    ]);
  });
});

describe('who the list belongs to', () => {
  const keepOne = () => writeEnquiryList([{ skuCode: 'CEM-1', quantity: null }]);

  it('is cleared on sign-out and on account deletion', async () => {
    signInAsBuyer();
    keepOne();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await signOut();
    expect(codes()).toEqual([]);

    signInAsBuyer();
    keepOne();
    clearSession();
    expect(codes()).toEqual([]);
  });

  it('is kept when a guest signs in, and when a session expires and the same person returns', () => {
    keepOne();
    signInAsBuyer();
    expect(codes()).toEqual(['CEM-1']);
    clearSession({ keepSellerDraft: true });
    expect(codes()).toEqual(['CEM-1']);
    signInAsBuyer();
    expect(codes()).toEqual(['CEM-1']);
  });

  it('is cleared, and screens told, when somebody else signs in after an expiry', () => {
    signInAsBuyer();
    keepOne();
    clearSession({ keepSellerDraft: true });
    const changed = vi.fn();
    window.addEventListener('bnb:browser-list', changed);
    setSession({ id: 'someone-else', name: 'B', phone: '9000000000', isOnboarded: true });
    expect(codes()).toEqual([]);
    expect(changed).toHaveBeenCalled();
    window.removeEventListener('bnb:browser-list', changed);
    clearSession();
  });

  it('remembers whose it is after the refused session has been forgotten', () => {
    const other = { id: 'someone-else', name: 'B', phone: '9000000000', isOnboarded: true };
    signInAsBuyer();
    keepOne();
    clearSession({ keepSellerDraft: true });
    // Typing in the property form does this, and so may a second expiry notice.
    forgetRefusedUser();
    clearSession({ keepSellerDraft: true });
    signInAsBuyer();
    expect(codes()).toEqual(['CEM-1']);
    clearSession({ keepSellerDraft: true });
    forgetRefusedUser();
    setSession(other);
    expect(codes()).toEqual([]);
    clearSession();
  });
});

describe('which shops start ticked', () => {
  const items = ['A', 'B', 'C'].map((skuCode) => ({ skuCode, quantity: null }));
  const rows = [
    row('A', 's1', 'Anand'),
    row('A', 's2', 'Bharat'),
    row('B', 's2', 'Bharat'),
    row('A', 's3', 'Chetan', false),
    row('B', 's3', 'Chetan', false),
    row('C', 's3', 'Chetan', false),
    row('A', 's4', 'Deepa'),
    row('B', 's4', 'Deepa', false),
    row('C', null, null),
  ];

  it('orders by items in stock, then items sold, then name, and never ticks one with no stock', () => {
    const shops = shopsFor(rows, items);
    const pick = reconcilePick(null, '580020', shops, items);
    expect(pick.order).toEqual(['s2', 's4', 's1', 's3']);
    expect(pick.picked).toEqual(['s2', 's4', 's1']);
  });

  it('ticks only the shop an item was added from, and shows it first', () => {
    const remembered = [{ skuCode: 'A', quantity: null, sellerId: 's1' }, ...items.slice(1)];
    const pick = reconcilePick(null, '580020', shopsFor(rows, remembered), remembered);
    expect(pick.order[0]).toBe('s1');
    expect(pick.picked).toEqual(['s1']);
  });

  it('ticks no other shop when the remembered one has nothing in stock', () => {
    const remembered = [{ skuCode: 'A', quantity: null, sellerId: 's3' }];
    expect(reconcilePick(null, '580020', shopsFor(rows, remembered), remembered).picked).toEqual(
      [],
    );
  });

  it('afterwards only drops shops, keeps their order, and starts again for another pincode', () => {
    const first = reconcilePick(null, '580020', shopsFor(rows, items), items);
    expect(reconcilePick(first, '580020', shopsFor(rows, items), items)).toBe(first);
    const onlyB = [items[1]!];
    const later = reconcilePick(first, '580020', shopsFor(rows, onlyB), onlyB);
    expect(later.order).toEqual(['s2', 's4', 's3']);
    expect(later.picked).toEqual(['s2', 's4']);
    expect(reconcilePick(later, '560001', shopsFor(rows, items), items).picked).toEqual([
      's2',
      's4',
      's1',
    ]);
  });
});
