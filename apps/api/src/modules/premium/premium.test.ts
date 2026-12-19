import assert from 'node:assert/strict';
import test from 'node:test';

import { PremiumService } from './premium.service.js';
import type { PremiumSettingsRow } from './premium.repository.js';

const BASE: PremiumSettingsRow = {
  isEnabled: true,
  pricePaise: 49_900n,
  freeTrialMonths: 3,
  freeMonthlyReveals: 5,
  memberMonthlyReveals: 50,
  isBillingEnabled: false,
  previousPricePaise: null,
  priceChangedAt: null,
  updatedAt: new Date('2026-08-01T00:00:00Z'),
};

function buildService(row: Partial<PremiumSettingsRow> = {}, seenAt: Date | null = null) {
  let stored: PremiumSettingsRow = { ...BASE, ...row };
  let markedSeen = false;

  const repository = {
    async getSettings() {
      return stored;
    },
    async saveSettings(input: Parameters<PremiumService['save']>[0] & Record<string, unknown>) {
      stored = { ...stored, ...(input as Partial<PremiumSettingsRow>), updatedAt: new Date() };
      return stored;
    },
    async findNoticeSeenAt() {
      return seenAt;
    },
    async markNoticeSeen() {
      markedSeen = true;
    },
  };

  return {
    service: new PremiumService(repository as never),
    stored: () => stored,
    markedSeen: () => markedSeen,
  };
}

test('withholds the price entirely when membership is switched off', async () => {
  // Not a flag beside a price: a price in the response is a price something can
  // render, and the honest answer when we are not selling is nothing.
  const { service } = buildService({ isEnabled: false });

  const seen = await service.getPublic('user-1');

  assert.equal(seen.isEnabled, false);
  assert.equal(seen.pricePaise, null);
  assert.equal(seen.freeTrialMonths, null);
  assert.equal(seen.priceNotice, null);
});

test('publishes the price and free months when membership is on', async () => {
  const { service } = buildService();

  const seen = await service.getPublic();

  assert.equal(seen.isEnabled, true);
  assert.equal(seen.pricePaise, 49_900);
  assert.equal(seen.freeTrialMonths, 3);
});

test('stamps a price change only when the price actually moved', async () => {
  const { service, stored } = buildService();

  await service.save({ isEnabled: true, pricePaise: 59_900, freeTrialMonths: 3 }, 'admin-1');

  assert.equal(stored().previousPricePaise, 49_900n, 'must remember what it was');
  assert.notEqual(stored().priceChangedAt, null);
});

test('saving the same price again does not re-notify anyone', async () => {
  // Otherwise every unrelated edit — switching membership off and on, changing
  // the free months — would ring the bell again and the notice would stop
  // meaning anything.
  const changedAt = new Date('2026-08-10T00:00:00Z');
  const { service, stored } = buildService({
    previousPricePaise: 39_900n,
    priceChangedAt: changedAt,
  });

  await service.save({ isEnabled: true, pricePaise: 49_900, freeTrialMonths: 6 }, 'admin-1');

  assert.equal(stored().priceChangedAt?.getTime(), changedAt.getTime(), 'must not restamp');
  assert.equal(stored().previousPricePaise, 39_900n);
  assert.equal(stored().freeTrialMonths, 6, 'but the edit itself must still save');
});

test('tells a signed-in reader what the price changed from', async () => {
  const { service } = buildService({
    previousPricePaise: 39_900n,
    priceChangedAt: new Date('2026-08-10T00:00:00Z'),
  });

  const seen = await service.getPublic('user-1');

  assert.deepEqual(seen.priceNotice, {
    previousPricePaise: 39_900,
    pricePaise: 49_900,
    changedAt: '2026-08-10T00:00:00.000Z',
  });
});

test('does not repeat a notice the reader already acknowledged', async () => {
  const { service } = buildService(
    { previousPricePaise: 39_900n, priceChangedAt: new Date('2026-08-10T00:00:00Z') },
    new Date('2026-08-11T00:00:00Z'),
  );

  assert.equal((await service.getPublic('user-1')).priceNotice, null);
});

test('shows a newer change to a reader who acknowledged an older one', async () => {
  const { service } = buildService(
    { previousPricePaise: 39_900n, priceChangedAt: new Date('2026-08-20T00:00:00Z') },
    new Date('2026-08-11T00:00:00Z'),
  );

  assert.notEqual((await service.getPublic('user-1')).priceNotice, null);
});

test('has nobody to notify when signed out', async () => {
  const { service } = buildService({
    previousPricePaise: 39_900n,
    priceChangedAt: new Date('2026-08-10T00:00:00Z'),
  });

  assert.equal((await service.getPublic()).priceNotice, null);
});

test('refuses a free, negative or fractional price', async () => {
  const { service } = buildService();

  for (const pricePaise of [0, -100, 49.5]) {
    await assert.rejects(
      () => service.save({ isEnabled: true, pricePaise, freeTrialMonths: 0 }, 'admin-1'),
      /whole number of paise/,
      `must refuse ${pricePaise}`,
    );
  }
});

test('refuses an absurd price rather than storing it', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.save({ isEnabled: true, pricePaise: 99_999_999, freeTrialMonths: 0 }, 'admin-1'),
    /whole number of paise/,
  );
});

test('refuses to save without saying whether membership is on', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.save({ pricePaise: 49_900, freeTrialMonths: 3 }, 'admin-1'),
    /switched on or off/,
  );
});

test('acknowledging a notice records it against the account', async () => {
  const { service, markedSeen } = buildService();

  await service.acknowledgeNotice('user-1');

  assert.equal(markedSeen(), true);
});

test('the contact-reveal allowance is the admin setting, and every visitor is told it', async () => {
  // Not a price: it is what everyone gets free, so it is shown even when
  // membership is switched off.
  const { service } = buildService({ freeMonthlyReveals: 7, isEnabled: false });

  assert.equal(await service.monthlyRevealAllowance(), 7);
  assert.equal((await service.getPublic()).freeMonthlyReveals, 7);
  assert.equal((await service.getForAdmin()).freeMonthlyReveals, 7);
});

test('an admin can change the reveal allowance, and leaving it out keeps it', async () => {
  const { service, stored } = buildService();

  await service.save({ isEnabled: true, pricePaise: 49_900, freeMonthlyReveals: 12 }, 'admin-1');
  assert.equal(stored().freeMonthlyReveals, 12);

  await service.save({ isEnabled: true, pricePaise: 49_900 }, 'admin-1');
  assert.equal(stored().freeMonthlyReveals, 12, 'an older form must not reset it');
});

test('refuses a reveal allowance below 1, above 1000, or not a whole number', async () => {
  for (const freeMonthlyReveals of [0, 1001, 2.5, '7', -1]) {
    const { service, stored } = buildService();

    await assert.rejects(
      service.save({ isEnabled: true, pricePaise: 49_900, freeMonthlyReveals }, 'admin-1'),
      { code: 'INVALID_REVEAL_ALLOWANCE' },
      `must refuse ${String(freeMonthlyReveals)}`,
    );
    assert.equal(stored().freeMonthlyReveals, 5);
  }
});

test('accepts the allowance at both ends of its range', async () => {
  for (const freeMonthlyReveals of [1, 1000]) {
    const { service, stored } = buildService();
    await service.save({ isEnabled: true, pricePaise: 49_900, freeMonthlyReveals }, 'admin-1');
    assert.equal(stored().freeMonthlyReveals, freeMonthlyReveals);
  }
});

test('a paying member gets their own allowance, set by an admin, and leaving it out keeps it', async () => {
  const { service, stored } = buildService({ memberMonthlyReveals: 40 });
  assert.equal(await service.memberMonthlyRevealAllowance(), 40);

  await service.save({ isEnabled: true, pricePaise: 49_900, memberMonthlyReveals: 80 }, 'admin-1');
  assert.equal(stored().memberMonthlyReveals, 80);

  await service.save({ isEnabled: true, pricePaise: 49_900 }, 'admin-1');
  assert.equal(stored().memberMonthlyReveals, 80, 'an older form must not reset it');
});

test('refuses a member allowance outside 1 to 1000', async () => {
  for (const memberMonthlyReveals of [0, 1001, 1.5, '9']) {
    const { service } = buildService();
    await assert.rejects(
      service.save({ isEnabled: true, pricePaise: 49_900, memberMonthlyReveals }, 'admin-1'),
      { code: 'INVALID_MEMBER_REVEAL_ALLOWANCE' },
    );
  }
});

test('the price is shown through the free launch but cannot be bought until charging is switched on', async () => {
  const launch = buildService({ isEnabled: true, isBillingEnabled: false });
  assert.equal((await launch.service.getPublic()).isPurchasable, false);
  assert.equal((await launch.service.getPublic()).pricePaise, 49_900);

  const selling = buildService({ isEnabled: true, isBillingEnabled: true });
  assert.equal((await selling.service.getPublic()).isPurchasable, true);

  const off = buildService({ isEnabled: false, isBillingEnabled: true });
  assert.equal((await off.service.getPublic()).isPurchasable, false);
});

test('charging stays off unless an admin switches it on, and an older form cannot flip it', async () => {
  const { service, stored } = buildService();

  await service.save({ isEnabled: true, pricePaise: 49_900 }, 'admin-1');
  assert.equal(stored().isBillingEnabled, false);

  await service.save({ isEnabled: true, pricePaise: 49_900, isBillingEnabled: true }, 'admin-1');
  assert.equal(stored().isBillingEnabled, true);

  await service.save({ isEnabled: true, pricePaise: 49_900 }, 'admin-1');
  assert.equal(stored().isBillingEnabled, true, 'left out keeps what is set');

  await assert.rejects(
    service.save({ isEnabled: true, pricePaise: 49_900, isBillingEnabled: 'yes' }, 'admin-1'),
    { code: 'INVALID_BILLING_ENABLED' },
  );
});
