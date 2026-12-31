import assert from 'node:assert/strict';
import test from 'node:test';

import { isOrderingOpen, OrderingService } from './ordering.service.js';

function withEnv(t: test.TestContext, values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) {
    const saved = process.env[name];
    t.after(() => {
      if (saved === undefined) delete process.env[name];
      else process.env[name] = saved;
    });
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

const LIVE_PAYMENTS = {
  NODE_ENV: 'production',
  CASHFREE_CLIENT_ID: 'test-only',
  CASHFREE_CLIENT_SECRET: 'test-only',
  CASHFREE_ENV: 'production',
};

function service(isOpen = false) {
  const row = { isOpen, updatedAt: new Date('2027-01-01T00:00:00Z') };
  return new OrderingService({
    getSettings: async () => ({ ...row }),
    save: async (input) => {
      row.isOpen = input.isOpen;
      return { ...row };
    },
  });
}

test('opening and closing takes effect at once, for orders and for the catalogue', async (t) => {
  withEnv(t, { ...LIVE_PAYMENTS, MATERIALS_ORDERING: undefined });
  const ordering = service();

  assert.equal(await ordering.isOpen(), false);
  assert.equal(isOrderingOpen(), false);

  assert.equal((await ordering.save({ isOpen: true }, 'admin')).isOpen, true);
  assert.equal(isOrderingOpen(), true);
  assert.deepEqual(await ordering.getPublic(), { isOpen: true });

  await ordering.save({ isOpen: false }, 'admin');
  assert.equal(isOrderingOpen(), false);
  assert.equal(await ordering.isOpen(), false);
});

test('ordering cannot be opened until online payment is set up, but can always be closed', async (t) => {
  withEnv(t, { ...LIVE_PAYMENTS, CASHFREE_CLIENT_ID: undefined, MATERIALS_ORDERING: undefined });
  const ordering = service(true);

  await assert.rejects(ordering.save({ isOpen: true }, 'admin'), { code: 'PAYMENTS_NOT_READY' });
  assert.equal((await ordering.save({ isOpen: false }, 'admin')).isOpen, false);
  assert.equal((await ordering.getForAdmin()).isPaymentReady, false);
});

test('anything but on or off is refused', async () => {
  for (const body of [undefined, null, {}, { isOpen: 'true' }, { isOpen: 1 }]) {
    await assert.rejects(service().save(body, 'admin'), { code: 'INVALID_ORDERING' });
  }
});

test('the live server ignores the developer’s MATERIALS_ORDERING', async (t) => {
  withEnv(t, { ...LIVE_PAYMENTS, MATERIALS_ORDERING: 'true' });
  assert.equal(await service().isOpen(), false);

  process.env.NODE_ENV = 'development';
  assert.equal(await service().isOpen(), true);
});
