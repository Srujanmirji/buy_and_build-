import assert from 'node:assert/strict';
import test from 'node:test';

import { effectiveStaffRoles } from '../identity/staff-roles.js';
import { DeliveryService } from './delivery.service.js';

const DRIVER = { id: 'driver-1', role: 'driver', staffRoles: [] };
const BUYER = { id: 'user-1', role: 'buyer', staffRoles: [] };

function buildService(order: Record<string, unknown> | null = {
  orderCode: 'BNB-1',
  status: 'dispatched',
  paymentStatus: 'paid',
  driverId: 'driver-1',
  deliveryCode: '123456',
}, holdDays = 3) {
  let dispatched: Record<string, unknown> | undefined;
  let delivered: Record<string, unknown> | undefined;

  const repository = {
    async listForDriver() {
      return [];
    },
    async findForDriver() {
      return order;
    },
    async tryDeliveryCode(_orderCode: string, driverId: string, given: string) {
      // The real query only checks this driver's dispatched job.
      if (order?.driverId !== driverId || order.status !== 'dispatched') return null;
      return given === order.deliveryCode ? 'right' : 'wrong';
    },
    async dispatch(orderCode: string, driverId: string, deliveryCode: string) {
      // The real query only matches a paid, confirmed, unclaimed order.
      if (order?.status !== 'confirmed' || order.paymentStatus !== 'paid' || order.driverId) {
        return null;
      }
      dispatched = { orderCode, driverId, deliveryCode };
      return { orderCode };
    },
    async deliver(
      orderCode: string,
      driverId: string,
      confirmation: string,
      holdDays: number,
    ) {
      if (order?.driverId !== driverId || order.status !== 'dispatched') return null;
      delivered = { orderCode, driverId, confirmation, holdDays };
      return { orderCode, deliveredAt: new Date(), deliveryConfirmation: confirmation };
    },
  };

  // The hold period as the settings row would answer it.
  const payouts = { holdDays: async () => holdDays };

  return {
    service: new DeliveryService(repository as never, payouts),
    dispatched: () => dispatched,
    delivered: () => delivered,
  };
}

test('being signed in is not being a driver', async () => {
  const { service } = buildService();

  await assert.rejects(() => service.myWork(BUYER), /for delivery staff/);
  await assert.rejects(() => service.dispatch(BUYER, 'BNB-1'), /for delivery staff/);
});

test('the code the customer gives is what proves delivery', async () => {
  const { service, delivered } = buildService();

  await service.deliver(DRIVER, 'BNB-1', { deliveryCode: '123456' });

  assert.equal(delivered()?.confirmation, 'otp');
});

test('a wrong code is refused, not shrugged off', async () => {
  const { service, delivered } = buildService();

  await assert.rejects(
    () => service.deliver(DRIVER, 'BNB-1', { deliveryCode: '999999' }),
    /does not match/,
  );
  assert.equal(delivered(), undefined);
});

test('an absent customer cannot be marked delivered without proof', async () => {
  // There is no photo upload yet, so "customer absent" would be a delivery
  // proven by nothing, starting the seller's payout clock on the driver's word.
  const { service, delivered } = buildService();

  await assert.rejects(
    () => service.deliver(DRIVER, 'BNB-1', { customerAbsent: true }),
    { statusCode: 400, code: 'PHOTO_PROOF_UNAVAILABLE' },
  );
  assert.equal(delivered(), undefined);
});

test("a delivery needs the customer's code", async () => {
  // Without it, a delivery would be proven by nothing but the driver's word.
  const { service, delivered } = buildService();

  await assert.rejects(() => service.deliver(DRIVER, 'BNB-1', {}), {
    code: 'DELIVERY_CODE_REQUIRED',
  });
  assert.equal(delivered(), undefined);
});

test('an order already delivered cannot be delivered again', async () => {
  // A second one would start the hold clock twice and could credit the seller
  // twice for one journey.
  const { service } = buildService({
    orderCode: 'BNB-1',
    status: 'delivered',
    paymentStatus: 'paid',
    driverId: 'driver-1',
    deliveryCode: '123456',
  });

  await assert.rejects(
    () => service.deliver(DRIVER, 'BNB-1', { deliveryCode: '123456' }),
    /already delivered/,
  );
});

test('goods cannot be delivered before they are collected', async () => {
  const { service } = buildService({
    orderCode: 'BNB-1',
    status: 'confirmed',
    paymentStatus: 'paid',
    driverId: null,
    deliveryCode: null,
  });

  await assert.rejects(
    () => service.deliver(DRIVER, 'BNB-1', { deliveryCode: '123456' }),
    /Collect the goods from the seller first/,
  );
});

test('another driver cannot close a job that is not his', async () => {
  const { service } = buildService({
    orderCode: 'BNB-1',
    status: 'dispatched',
    paymentStatus: 'paid',
    driverId: 'driver-2',
    deliveryCode: '123456',
  });

  await assert.rejects(
    () => service.deliver(DRIVER, 'BNB-1', { deliveryCode: '123456' }),
    /not assigned to you/,
  );
});

test('an unpaid order is not a job', async () => {
  // Driving to a seller for goods nobody has bought is a wasted morning.
  const { service } = buildService({
    orderCode: 'BNB-1',
    status: 'confirmed',
    paymentStatus: 'unpaid',
    driverId: null,
    deliveryCode: null,
  });

  await assert.rejects(() => service.dispatch(DRIVER, 'BNB-1'), /has not been paid/);
});

test('a job another driver has taken says so, rather than failing blankly', async () => {
  // A driver standing at a gate needs to know whether to wait, ring the
  // office, or move on.
  const { service } = buildService({
    orderCode: 'BNB-1',
    status: 'confirmed',
    paymentStatus: 'paid',
    driverId: 'driver-2',
    deliveryCode: null,
  });

  await assert.rejects(() => service.dispatch(DRIVER, 'BNB-1'), /Another driver has already/);
});

test('taking a job generates a six-digit code', async () => {
  const { service, dispatched } = buildService({
    orderCode: 'BNB-1',
    status: 'confirmed',
    paymentStatus: 'paid',
    driverId: null,
    deliveryCode: null,
  });

  await service.dispatch(DRIVER, 'BNB-1');

  assert.match(String(dispatched()?.deliveryCode), /^[0-9]{6}$/);
});

test('an admin can act as a driver, for the times nobody else can', async () => {
  const { service, delivered } = buildService({
    orderCode: 'BNB-1',
    status: 'dispatched',
    paymentStatus: 'paid',
    driverId: 'admin-1',
    deliveryCode: '123456',
  });

  await service.deliver({ id: 'admin-1', role: 'admin', staffRoles: ['head_admin'] }, 'BNB-1', { deliveryCode: '123456' });

  assert.equal(delivered()?.confirmation, 'otp');
});


test('delivering starts the seller\'s payment clock, from the setting in force', async () => {
  // The clock starts at delivery, not at payment. On a five-day delivery a
  // hold measured from payment would expire before the customer had the goods,
  // and the window would protect nobody.
  const { service, delivered } = buildService(undefined, 2);

  await service.deliver({ id: 'driver-1', role: 'driver', staffRoles: [] }, 'BNB-1', {
    deliveryCode: '123456',
  });

  assert.equal(delivered()?.holdDays, 2);
});

test('the hold period is read per delivery, not captured once at boot', async () => {
  // The client had not decided between two days and three. Changing the
  // setting has to reach the next delivery without a deploy or a restart.
  const { service, delivered } = buildService(undefined, 7);

  await service.deliver({ id: 'driver-1', role: 'driver', staffRoles: [] }, 'BNB-1', {
    deliveryCode: '123456',
  });

  assert.equal(delivered()?.holdDays, 7);
});

test('taking a job never hands the driver the customer\'s code', async () => {
  // The code proves the customer was at the door only if the driver could not
  // have known it. The no-GPS decision rests on exactly that.
  const { service, dispatched } = buildService({
    orderCode: 'BNB-1',
    status: 'confirmed',
    paymentStatus: 'paid',
    driverId: null,
    deliveryCode: null,
  });

  const taken = await service.dispatch(DRIVER, 'BNB-1');

  // A code was made — it is on the order, for the customer...
  assert.match(String(dispatched()?.deliveryCode), /^[0-9]{6}$/);
  // ...and none of it came back to the driver.
  assert.equal('deliveryCode' in taken, false);
  assert.doesNotMatch(JSON.stringify(taken), /\d{6}/);
});

test('a head admin from HEAD_ADMIN_PHONES passes the delivery gate, whatever the account role', async () => {
  const { service, dispatched } = buildService({
    orderCode: 'BNB-1',
    status: 'confirmed',
    paymentStatus: 'paid',
    driverId: null,
    deliveryCode: null,
  });
  const account = { phone: '+919999900001', role: 'buyer' as const };
  const owner = { id: 'owner-1', ...account, staffRoles: effectiveStaffRoles(account, [account.phone]) };

  await service.dispatch(owner, 'BNB-1');

  assert.match(String(dispatched()?.deliveryCode), /^[0-9]{6}$/);
});

test('a staff role short of head admin does not pass the delivery gate', async () => {
  const { service } = buildService();

  await assert.rejects(
    service.myWork({ id: 'staff-1', role: 'buyer', staffRoles: ['catalogue_ops'] }),
    { code: 'NOT_A_DRIVER' },
  );
});
