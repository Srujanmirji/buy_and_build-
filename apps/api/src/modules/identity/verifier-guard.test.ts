import assert from 'node:assert/strict';
import test from 'node:test';

import { ForbiddenError } from '../../platform/http/app-error.js';
import type { IdentityRepository, IdentityUser } from './identity.repository.js';
import { IdentityService } from './identity.service.js';
import { refuseOwnReview } from './refuse-own-review.js';

function serviceFor(role: IdentityUser['role']) {
  const repository = {
    async findUserBySessionToken() {
      return {
        id: 'user-1',
        role,
        disabledAt: null,
        isOnboarded: true,
        phone: '+919845012345',
        fullName: null,
        buyerRole: null,
        pincode: null,
        sessionCreatedAt: new Date(),
      };
    },
  } as unknown as IdentityRepository;
  return new IdentityService(repository, async () => '+919845012345');
}

const refused = (error: unknown) =>
  error instanceof ForbiddenError && error.code === 'VERIFIER_REQUIRED';

test('the verification team and admins pass the verifier check', async () => {
  for (const role of ['verifier', 'admin'] as const) {
    assert.equal((await serviceFor(role).requireVerifier('token')).role, role);
  }
});

test('nobody else passes the verifier check', async () => {
  for (const role of ['buyer', 'agent', 'driver'] as const) {
    await assert.rejects(serviceFor(role).requireVerifier('token'), refused, role);
  }
});

test('a verifier is not an admin', async () => {
  await assert.rejects(
    serviceFor('verifier').requireAdmin('token'),
    (error: unknown) => error instanceof ForbiddenError && error.code === 'ADMIN_REQUIRED',
  );
});

test('deciding your own record: only an admin may, and a missing role counts as not one', () => {
  const own = (error: unknown) =>
    error instanceof ForbiddenError && error.code === 'CANNOT_REVIEW_OWN';

  assert.throws(() => refuseOwnReview('u1', 'u1', ['verifier']), own);
  assert.throws(() => refuseOwnReview('u1', 'u1', undefined), own);
  assert.throws(() => refuseOwnReview('u1', 'u1', []), own);
  assert.doesNotThrow(() => refuseOwnReview('u1', 'u1', ['head_admin']));
  assert.doesNotThrow(() => refuseOwnReview('u1', 'u2', ['verifier']));
});
