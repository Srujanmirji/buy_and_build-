import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Membership } from '@buybuild/contracts/types';
import {
  onSaleHere,
  planForProduct,
  plansOnSale,
  settlePurchase,
  showsPremium,
  type HeldPurchase,
  type SettleDeps,
} from './purchaseFlow.ts';

const IDS = { viewer: 'viewer_monthly', owner: 'owner_monthly' } as const;
const MEMBER: Membership = { isMember: true, state: 'active', renewsAt: null, endsAt: null };

class FakeApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function held(over: Partial<HeldPurchase> = {}): HeldPurchase & { finished: number } {
  const state = { finished: 0 };
  return Object.assign(state, {
    productId: 'viewer_monthly',
    purchaseId: '1000',
    isPending: false,
    finish: async () => {
      state.finished += 1;
    },
    ...over,
  });
}

function deps(verify: SettleDeps['verify']): SettleDeps {
  return { productIds: IDS, verify };
}

test('maps a product id to its plan, and anything else to nothing', () => {
  assert.equal(planForProduct(IDS, 'viewer_monthly'), 'viewer');
  assert.equal(planForProduct(IDS, 'owner_monthly'), 'owner');
  assert.equal(planForProduct(IDS, 'something_else'), null);
  assert.equal(
    planForProduct({ viewer: '', owner: '' }, ''),
    null,
    'an unset product id never matches',
  );
});

test('finishes a purchase only after the server confirmed it, and sends the plan and id', async () => {
  const calls: string[] = [];
  const purchase = held();

  const result = await settlePurchase(
    deps(async (input) => {
      calls.push(`${input.plan}:${input.purchaseId}:finished=${purchase.finished}`);
      return MEMBER;
    }),
    purchase,
  );

  assert.deepEqual(result, { kind: 'verified', plan: 'viewer' });
  assert.deepEqual(calls, ['viewer:1000:finished=0'], 'not finished before the server answered');
  assert.equal(purchase.finished, 1);
});

test('the owner product is verified as the owner plan', async () => {
  const seen: string[] = [];
  await settlePurchase(
    deps(async (input) => (seen.push(input.plan), MEMBER)),
    held({ productId: 'owner_monthly' }),
  );
  assert.deepEqual(seen, ['owner']);
});

test('a purchase the server could not be reached for is not finished, so it is tried again', async () => {
  const purchase = held();

  const result = await settlePurchase(
    deps(async () => {
      throw new TypeError('Network request failed');
    }),
    purchase,
  );

  assert.equal(result.kind, 'failed');
  assert.equal(purchase.finished, 0);
});

test('a server error is retried, not reported as a refusal', async () => {
  const purchase = held();

  const result = await settlePurchase(
    deps(async () => {
      throw new FakeApiError('boom', 500, 'INTERNAL');
    }),
    purchase,
  );

  assert.equal(result.kind, 'failed');
  assert.equal(purchase.finished, 0);
});

test('a purchase that belongs to another account is refused in plain words and left with the store', async () => {
  const purchase = held();

  const result = await settlePurchase(
    deps(async () => {
      throw new FakeApiError('x', 409, 'PURCHASE_ALREADY_USED');
    }),
    purchase,
  );

  assert.equal(result.kind, 'refused');
  assert.match(result.kind === 'refused' ? result.message : '', /different Buy N Build account/);
  assert.equal(purchase.finished, 0);
});

test('every server refusal has words for a person', async () => {
  for (const code of ['ALREADY_SUBSCRIBED', 'INVALID_PURCHASE', 'BILLING_UNAVAILABLE']) {
    const result = await settlePurchase(
      deps(async () => {
        throw new FakeApiError('x', code === 'INVALID_PURCHASE' ? 400 : 409, code);
      }),
      held(),
    );
    assert.equal(result.kind, 'refused', code);
  }
});

test('a product that is not ours, or a purchase with no id, is left alone and never sent', async () => {
  let asked = 0;
  const verify = async () => (asked++, MEMBER);

  assert.deepEqual(await settlePurchase(deps(verify), held({ productId: 'other' })), {
    kind: 'ignored',
  });
  assert.deepEqual(await settlePurchase(deps(verify), held({ purchaseId: null })), {
    kind: 'ignored',
  });
  assert.equal(asked, 0);
});

test('a purchase still waiting on the store is neither checked nor finished', async () => {
  let asked = 0;
  const purchase = held({ isPending: true });

  assert.deepEqual(
    await settlePurchase(
      deps(async () => (asked++, MEMBER)),
      purchase,
    ),
    { kind: 'pending' },
  );
  assert.equal(asked, 0);
  assert.equal(purchase.finished, 0);
});

test('a store that cannot finish a verified purchase still leaves the person a member', async () => {
  const purchase = held({
    finish: async () => {
      throw new Error('store busy');
    },
  });

  assert.deepEqual(
    await settlePurchase(
      deps(async () => MEMBER),
      purchase,
    ),
    { kind: 'verified', plan: 'viewer' },
  );
});

test('Premium is hidden while nothing is on sale, and kept for someone who already pays', () => {
  const base = {
    isSignedIn: true,
    isPurchasable: false,
    isOwnerPurchasable: false,
    holdsMembership: false,
  };

  assert.equal(showsPremium(base), false);
  assert.equal(showsPremium({ ...base, isPurchasable: true }), true);
  assert.equal(showsPremium({ ...base, isOwnerPurchasable: true }), true);
  assert.equal(showsPremium({ ...base, holdsMembership: true }), true);
  assert.equal(showsPremium({ ...base, isPurchasable: true, isSignedIn: false }), false);
});

test('only plans that are on sale are offered', () => {
  assert.deepEqual(plansOnSale({ isPurchasable: true, isOwnerPurchasable: false }), ['viewer']);
  assert.deepEqual(plansOnSale({ isPurchasable: true, isOwnerPurchasable: true }), [
    'viewer',
    'owner',
  ]);
  assert.deepEqual(plansOnSale({ isPurchasable: false, isOwnerPurchasable: false }), []);
});

test('a build with no store products has nothing on sale, whatever the server says', () => {
  const server = { isPurchasable: true, isOwnerPurchasable: true };
  assert.deepEqual(onSaleHere(server, { viewer: '', owner: '' }), { isPurchasable: false, isOwnerPurchasable: false });
  assert.deepEqual(onSaleHere(server, { viewer: 'v', owner: '' }), { isPurchasable: true, isOwnerPurchasable: false });
  assert.deepEqual(onSaleHere(undefined, IDS), { isPurchasable: false, isOwnerPurchasable: false });
});

test('at launch settings Premium is shown to nobody who does not already pay', () => {
  const launch = onSaleHere({ isPurchasable: true, isOwnerPurchasable: false }, { viewer: '', owner: '' });
  assert.equal(showsPremium({ isSignedIn: true, ...launch, holdsMembership: false }), false);
  assert.equal(showsPremium({ isSignedIn: true, ...launch, holdsMembership: true }), true);
});
